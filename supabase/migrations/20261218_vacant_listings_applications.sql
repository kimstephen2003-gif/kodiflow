-- Shareable vacant-unit listings and tenant applications.
-- The public listing page reads vacant units through a security-definer RPC
-- that returns only non-personal fields. Applications are written through a
-- second RPC that resolves the owner from units.user_id server-side, so the
-- anon role never reads the applications table or any tenant PII.
-- Safe to run more than once.
-- ---------------------------------------------------------------------------
-- Applications (landlord-only table)
-- ---------------------------------------------------------------------------
create table
  if not exists public.rental_applications (
    id uuid primary key default gen_random_uuid(),
    unit_id text not null,
    user_id text not null,
    property_name text,
    unit_label text,
    applicant_name text not null,
    applicant_phone text not null,
    applicant_email text,
    id_number text,
    occupation text,
    preferred_move_in date,
    occupants integer not null default 1,
    notes text,
    status text not null default 'pending',
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now()
  );
create index if not exists rental_applications_unit_id_idx on public.rental_applications (unit_id);
create index if not exists rental_applications_user_id_idx on public.rental_applications (user_id);
alter table
  public.rental_applications
  enable row level security;
-- The anon role must never read applications: no select grant, no policy.
revoke all on public.rental_applications
from
  anon;
grant
select
,
update
,
  delete on public.rental_applications to authenticated;
drop policy if exists "Owners manage rental applications" on public.rental_applications;
create policy "Owners manage rental applications" on public.rental_applications for all to authenticated
using
  (auth.uid()::text = user_id::text)
with
check (auth.uid()::text = user_id::text);
-- ---------------------------------------------------------------------------
-- Public vacant-unit directory
-- Returns ONLY non-personal fields. Never tenant names, phones, balances or
-- PINs. Units are owned through units.user_id.
-- ---------------------------------------------------------------------------
create
or replace function public.get_public_vacant_units(p_owner_id text default null) returns table (
  unit_id text,
  user_id text,
  property_name text,
  unit_label text,
  unit_type text,
  floor integer,
  monthly_rent numeric,
  deposit numeric,
  water_rate numeric,
  electricity_rate numeric,
  electricity_billing_mode text,
  fixed_electricity_fee numeric,
  garbage_fee numeric
) language sql security definer stable
set
  search_path = public as
$$
select
  u.id::text as unit_id,
  u.user_id::text as user_id,
  coalesce(p.name, 'KodiFlow Property')::text as property_name,
  u.unit_number::text as unit_label,
  coalesce(nullif(u.type, ''), 'Unit')::text as unit_type,
  case
    when trim(coalesce(u.floor::text, '')) ~ '^-?[0-9]+$' then trim(u.floor::text)::integer
    when lower(trim(coalesce(u.floor::text, ''))) in ('g', 'gf', 'ground', 'ground floor') then 0
    when substring(coalesce(u.floor::text, '')
      from
        '[0-9]+') is not null then substring(u.floor::text
      from
        '[0-9]+')::integer
    else 1
  end as floor,
  coalesce(u.rent_amount, 0)::numeric as monthly_rent,
  greatest(
    coalesce(u.deposit_amount, 0),
    coalesce(u.security_deposit_held, 0)
  )::numeric as deposit,
  coalesce(p.water_rate_per_cubic_meter, 0)::numeric as water_rate,
  coalesce(p.electricity_rate_per_kwh, 0)::numeric as electricity_rate,
  coalesce(p.electricity_billing_mode, 'metered')::text as electricity_billing_mode,
  coalesce(p.fixed_electricity_fee, 0)::numeric as fixed_electricity_fee,
  coalesce(p.garbage_fee_monthly, 0)::numeric as garbage_fee
from
  public.units u
  left join public.properties p on p.id = u.property_id
where
  lower(coalesce(u.status, '')) = 'vacant'
  and (
    p_owner_id is null
    or u.user_id::text = p_owner_id
  )
order by
  coalesce(p.name, ''),
  u.unit_number;
$$
;
revoke all on function public.get_public_vacant_units(text)
from
  public;
grant execute on function public.get_public_vacant_units(text) to anon,
authenticated;
-- ---------------------------------------------------------------------------
-- Application submission
-- Validates the unit exists and is vacant, then resolves the owner from
-- units.user_id. The client can never choose the owner.
-- ---------------------------------------------------------------------------
create
or replace function public.submit_rental_application(
  p_unit_id text,
  p_applicant_name text,
  p_applicant_phone text,
  p_applicant_email text default null,
  p_id_number text default null,
  p_occupation text default null,
  p_preferred_move_in date default null,
  p_occupants integer default 1,
  p_notes text default null
) returns jsonb language plpgsql security definer
set
  search_path = public as
$$
declare
v_unit public.units % rowtype;
v_property_name text;
v_application_id uuid := gen_random_uuid();
v_name text := btrim(coalesce(p_applicant_name, ''));
v_phone text := btrim(coalesce(p_applicant_phone, ''));
v_occupants integer := least(50, greatest(1, coalesce(p_occupants, 1)));
begin
if length(v_name) < 2 then raise exception 'Enter the applicant full name.';
end if;
if length(regexp_replace(v_phone, '[^0-9]', '', 'g')) < 9 then raise exception 'Enter a valid applicant phone number.';
end if;
select
  * into v_unit
from
  public.units
where
  id::text = p_unit_id;
if not found then raise exception 'Unit not found.';
end if;
if lower(coalesce(v_unit.status, '')) <> 'vacant' then raise exception 'This unit is no longer available.';
end if;
if v_unit.user_id is null then raise exception 'This unit is not linked to an owner yet.';
end if;
select
  name into v_property_name
from
  public.properties
where
  id = v_unit.property_id;
insert into
  public.rental_applications (
    id,
    unit_id,
    user_id,
    property_name,
    unit_label,
    applicant_name,
    applicant_phone,
    applicant_email,
    id_number,
    occupation,
    preferred_move_in,
    occupants,
    notes,
    status
  )
values
  (
    v_application_id,
    v_unit.id::text,
    v_unit.user_id::text,
    v_property_name,
    v_unit.unit_number,
    left(v_name, 120),
    left(v_phone, 32),
    nullif(
      left(btrim(coalesce(p_applicant_email, '')), 160),
      ''
    ),
    nullif(left(btrim(coalesce(p_id_number, '')), 40), ''),
    nullif(left(btrim(coalesce(p_occupation, '')), 80), ''),
    p_preferred_move_in,
    v_occupants,
    nullif(left(btrim(coalesce(p_notes, '')), 1000), ''),
    'pending'
  );
return jsonb_build_object('id', v_application_id, 'status', 'pending');
end;
$$
;
revoke all on function public.submit_rental_application(
  text,
  text,
  text,
  text,
  text,
  text,
  date,
  integer,
  text
)
from
  public;
grant execute on function public.submit_rental_application(
  text,
  text,
  text,
  text,
  text,
  text,
  date,
  integer,
  text
) to anon,
authenticated;
notify pgrst,
'reload schema';