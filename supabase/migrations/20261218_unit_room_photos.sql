-- Room photos for vacant-unit listings.
-- Owners upload photos of each room to the public 'unit-photos' bucket and
-- record them in public.unit_photos. The public listing page reads them
-- through a security-definer RPC that only exposes photos of vacant units.
-- Safe to run more than once.

-- ---------------------------------------------------------------------------
-- Storage bucket and policies
-- ---------------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'unit-photos',
  'unit-photos',
  true,
  5242880,
  array['image/jpeg', 'image/png', 'image/webp']
)
on conflict (id) do update
set public = excluded.public,
    file_size_limit = excluded.file_size_limit,
    allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "Public read unit photos" on storage.objects;
create policy "Public read unit photos"
  on storage.objects for select
  using (bucket_id = 'unit-photos');

drop policy if exists "Owners upload unit photos" on storage.objects;
create policy "Owners upload unit photos"
  on storage.objects for insert
  to authenticated
  with check (
    bucket_id = 'unit-photos'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

drop policy if exists "Owners update unit photos" on storage.objects;
create policy "Owners update unit photos"
  on storage.objects for update
  to authenticated
  using (
    bucket_id = 'unit-photos'
    and (storage.foldername(name))[1] = auth.uid()::text
  )
  with check (
    bucket_id = 'unit-photos'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

drop policy if exists "Owners delete unit photos" on storage.objects;
create policy "Owners delete unit photos"
  on storage.objects for delete
  to authenticated
  using (
    bucket_id = 'unit-photos'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

-- ---------------------------------------------------------------------------
-- Photo metadata (owner-only table)
-- ---------------------------------------------------------------------------
create table if not exists public.unit_photos (
  id uuid primary key default gen_random_uuid(),
  unit_id text not null,
  user_id text not null,
  storage_path text not null,
  public_url text not null,
  room_label text not null default 'Living Room',
  caption text,
  sort_order integer not null default 0,
  is_cover boolean not null default false,
  created_at timestamptz not null default now()
);

create index if not exists unit_photos_unit_id_idx on public.unit_photos (unit_id);
create index if not exists unit_photos_user_id_idx on public.unit_photos (user_id);

alter table public.unit_photos enable row level security;

revoke all on public.unit_photos from anon;
grant select, insert, update, delete on public.unit_photos to authenticated;

drop policy if exists "Owners manage unit photos" on public.unit_photos;
create policy "Owners manage unit photos"
  on public.unit_photos for all
  to authenticated
  using (auth.uid()::text = user_id::text)
  with check (auth.uid()::text = user_id::text);

-- ---------------------------------------------------------------------------
-- Public photo feed for vacant units
-- Returns only the display fields. Never tenant names, phones or balances.
-- ---------------------------------------------------------------------------
create or replace function public.get_public_vacant_unit_photos(
  p_owner_id text default null
)
returns table (
  id uuid,
  unit_id text,
  public_url text,
  room_label text,
  caption text,
  sort_order integer,
  is_cover boolean
)
language sql
security definer
stable
set search_path = public
as $$
  select
    up.id,
    up.unit_id::text as unit_id,
    up.public_url::text as public_url,
    up.room_label::text as room_label,
    coalesce(up.caption, '')::text as caption,
    up.sort_order,
    up.is_cover
  from public.unit_photos up
  join public.units u on u.id::text = up.unit_id::text
  where lower(coalesce(u.status, '')) = 'vacant'
    and (p_owner_id is null or u.user_id::text = p_owner_id)
  order by up.is_cover desc, up.sort_order asc, up.created_at asc;
$$;

revoke all on function public.get_public_vacant_unit_photos(text) from public;
grant execute on function public.get_public_vacant_unit_photos(text)
  to anon, authenticated;

notify pgrst, 'reload schema';
