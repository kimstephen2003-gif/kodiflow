-- Bulk meter reading sheet with photo proof and tenant portal read-back.
-- One row per owner, unit, billing period ('YYYY-MM') and utility type.
-- Safe to run more than once.

-- ---------------------------------------------------------------------------
-- Storage bucket for meter photos
-- ---------------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'meter-photos',
  'meter-photos',
  true,
  5242880,
  array['image/jpeg', 'image/png', 'image/webp']
)
on conflict (id) do update
set
  name = excluded.name,
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

-- Owners manage only their own folder. No anon policy is created, so the
-- bucket cannot be listed or enumerated; public object URLs still load in
-- <img> tags on /?tenant=1.
drop policy if exists "Meter photos owner select" on storage.objects;
create policy "Meter photos owner select"
  on storage.objects for select
  to authenticated
  using (
    bucket_id = 'meter-photos'
    and (storage.foldername(name))[1] = (select auth.uid()::text)
  );

drop policy if exists "Meter photos owner insert" on storage.objects;
create policy "Meter photos owner insert"
  on storage.objects for insert
  to authenticated
  with check (
    bucket_id = 'meter-photos'
    and (storage.foldername(name))[1] = (select auth.uid()::text)
  );

drop policy if exists "Meter photos owner update" on storage.objects;
create policy "Meter photos owner update"
  on storage.objects for update
  to authenticated
  using (
    bucket_id = 'meter-photos'
    and (storage.foldername(name))[1] = (select auth.uid()::text)
  )
  with check (
    bucket_id = 'meter-photos'
    and (storage.foldername(name))[1] = (select auth.uid()::text)
  );

drop policy if exists "Meter photos owner delete" on storage.objects;
create policy "Meter photos owner delete"
  on storage.objects for delete
  to authenticated
  using (
    bucket_id = 'meter-photos'
    and (storage.foldername(name))[1] = (select auth.uid()::text)
  );

-- ---------------------------------------------------------------------------
-- Meter readings
-- ---------------------------------------------------------------------------
create table if not exists public.unit_meter_readings (
  id uuid primary key default gen_random_uuid(),
  user_id text not null,
  property_id text,
  unit_id text not null,
  billing_period text not null,
  utility_type text not null check (utility_type in ('water', 'electricity')),
  previous_reading numeric(12,2) not null default 0,
  current_reading numeric(12,2) not null,
  units_consumed numeric(12,2) not null default 0,
  rate_per_unit numeric(12,2) not null default 0,
  total_charge numeric(12,2) not null default 0,
  reading_date date not null default current_date,
  photo_storage_path text,
  photo_url text,
  notes text,
  applied_to_bill boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create unique index if not exists unit_meter_readings_unique_idx
  on public.unit_meter_readings (user_id, unit_id, billing_period, utility_type);

create index if not exists unit_meter_readings_user_period_idx
  on public.unit_meter_readings (user_id, billing_period, utility_type);

create index if not exists unit_meter_readings_unit_period_idx
  on public.unit_meter_readings (unit_id, billing_period);

alter table public.unit_meter_readings enable row level security;

revoke all on table public.unit_meter_readings from anon;
grant select, insert, update, delete on table public.unit_meter_readings to authenticated;

drop policy if exists "Owners read meter readings" on public.unit_meter_readings;
create policy "Owners read meter readings"
  on public.unit_meter_readings for select
  to authenticated
  using ((select auth.uid()::text) = user_id::text);

drop policy if exists "Owners insert meter readings" on public.unit_meter_readings;
create policy "Owners insert meter readings"
  on public.unit_meter_readings for insert
  to authenticated
  with check ((select auth.uid()::text) = user_id::text);

drop policy if exists "Owners update meter readings" on public.unit_meter_readings;
create policy "Owners update meter readings"
  on public.unit_meter_readings for update
  to authenticated
  using ((select auth.uid()::text) = user_id::text)
  with check ((select auth.uid()::text) = user_id::text);

drop policy if exists "Owners delete meter readings" on public.unit_meter_readings;
create policy "Owners delete meter readings"
  on public.unit_meter_readings for delete
  to authenticated
  using ((select auth.uid()::text) = user_id::text);

create or replace function public.touch_unit_meter_reading()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists unit_meter_readings_touch on public.unit_meter_readings;
create trigger unit_meter_readings_touch
  before update on public.unit_meter_readings
  for each row execute function public.touch_unit_meter_reading();

-- ---------------------------------------------------------------------------
-- Tenant portal: meter proof for one verified unit.
-- Same phone + PIN guard as the other /?tenant=1 RPCs.
-- ---------------------------------------------------------------------------
create or replace function public.get_tenant_meter_readings(
  p_phone text,
  p_secret text,
  p_unit_id text default null
)
returns table (
  id uuid,
  billing_period text,
  utility_type text,
  previous_reading numeric,
  current_reading numeric,
  units_consumed numeric,
  rate_per_unit numeric,
  total_charge numeric,
  reading_date date,
  photo_url text,
  notes text
)
language plpgsql
security definer
stable
set search_path = public, extensions
as $$
declare
  v_phone text := public.normalize_kenyan_phone(p_phone);
  v_hash text;
begin
  if v_phone is null or v_phone !~ '^254[17][0-9]{8}$' then
    raise exception 'Enter a valid Kenyan phone number: 07…, 01…, or +254…';
  end if;

  select secret_hash into v_hash
  from public.tenant_accounts
  where phone = v_phone;

  if v_hash is null then
    raise exception 'No tenant account found for this phone number. Create an account first.';
  end if;

  if crypt(coalesce(p_secret, ''), v_hash) <> v_hash then
    raise exception 'Incorrect PIN or password. Try again, or ask your landlord to reset your account.';
  end if;

  return query
  select
    r.id,
    r.billing_period,
    r.utility_type,
    r.previous_reading,
    r.current_reading,
    r.units_consumed,
    r.rate_per_unit,
    r.total_charge,
    r.reading_date,
    r.photo_url,
    r.notes
  from public.unit_meter_readings r
  join public.units u on u.id = r.unit_id
  where (p_unit_id is null or u.id = p_unit_id)
    and r.user_id::text = u.user_id::text
    and (
      public.normalize_kenyan_phone(u.tenant_phone) = v_phone
      or exists (
        select 1
        from jsonb_array_elements_text(
          coalesce(u.secondary_phones, '[]'::jsonb)
        ) as secondary(value)
        where public.normalize_kenyan_phone(secondary.value) = v_phone
      )
    )
  order by r.billing_period desc, r.utility_type asc;
end;
$$;

revoke all on function public.get_tenant_meter_readings(text, text, text) from public;
grant execute on function public.get_tenant_meter_readings(text, text, text)
  to anon, authenticated;

notify pgrst, 'reload schema';
