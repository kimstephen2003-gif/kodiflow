-- Digital tenancy agreements and move-in checklists.
-- One agreement per unit. Landlords build and send it from the workspace;
-- tenants review and sign it from the phone-keyed tenant portal.
-- Safe to run more than once.

create table if not exists public.tenancy_agreements (
  id text primary key,
  user_id uuid references auth.users (id) on delete set null,
  property_id text references public.properties (id) on delete cascade,
  unit_id text not null references public.units (id) on delete cascade,
  property_name text not null default '',
  unit_label text not null default '',
  landlord_name text not null default '',
  tenant_name text not null default '',
  tenant_phone text,
  lease_start_date date,
  lease_type text not null default 'month-to-month',
  notice_period_days integer not null default 30,
  monthly_rent numeric not null default 0,
  security_deposit numeric not null default 0,
  water_terms text,
  electricity_terms text,
  garbage_terms text,
  clauses jsonb not null default '[]'::jsonb,
  checklist jsonb not null default '[]'::jsonb,
  opening_water_reading numeric not null default 0,
  opening_electricity_reading numeric not null default 0,
  status text not null default 'pending_signature',
  signature_name text,
  tenant_id_number text,
  signed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create unique index if not exists tenancy_agreements_unit_id_key
  on public.tenancy_agreements (unit_id);
create index if not exists tenancy_agreements_property_id_idx
  on public.tenancy_agreements (property_id);
create index if not exists tenancy_agreements_status_idx
  on public.tenancy_agreements (status);

alter table public.tenancy_agreements enable row level security;

-- Owners read and write agreements for their own buildings.
drop policy if exists "Owners manage tenancy agreements" on public.tenancy_agreements;
create policy "Owners manage tenancy agreements"
  on public.tenancy_agreements for all
  to authenticated
  using (
    exists (
      select 1
      from public.properties p
      where p.id = tenancy_agreements.property_id
        and p.user_id = auth.uid()
    )
  )
  with check (
    exists (
      select 1
      from public.properties p
      where p.id = tenancy_agreements.property_id
        and p.user_id = auth.uid()
    )
  );

-- The tenant portal is phone-keyed by design (see stage 3 payments): tenants
-- read the agreement for their matched unit without an account. The National
-- ID column is withheld from the anon role through column-level grants.
drop policy if exists "Tenant portal reads tenancy agreements" on public.tenancy_agreements;
create policy "Tenant portal reads tenancy agreements"
  on public.tenancy_agreements for select
  to anon
  using (true);

revoke all on public.tenancy_agreements from anon;
grant select (
  id,
  property_id,
  unit_id,
  property_name,
  unit_label,
  landlord_name,
  tenant_name,
  tenant_phone,
  lease_start_date,
  lease_type,
  notice_period_days,
  monthly_rent,
  security_deposit,
  water_terms,
  electricity_terms,
  garbage_terms,
  clauses,
  checklist,
  opening_water_reading,
  opening_electricity_reading,
  status,
  signature_name,
  signed_at,
  created_at,
  updated_at
) on public.tenancy_agreements to anon;

-- Keep updated_at honest on every edit and signature.
create or replace function public.touch_tenancy_agreement()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists tenancy_agreements_touch on public.tenancy_agreements;
create trigger tenancy_agreements_touch
  before update on public.tenancy_agreements
  for each row execute function public.touch_tenancy_agreement();

-- Tenant signature. Runs as definer so the anon tenant can update exactly one
-- row (the agreement matching their unit) without an RLS policy that would
-- otherwise let anyone edit any agreement.
create or replace function public.sign_tenancy_agreement(
  p_agreement_id text,
  p_unit_id text,
  p_signature_name text,
  p_tenant_id_number text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_agreement public.tenancy_agreements%rowtype;
  v_name text := btrim(coalesce(p_signature_name, ''));
  v_id text := nullif(
    upper(regexp_replace(coalesce(p_tenant_id_number, ''), '[^0-9A-Za-z]', '', 'g')),
    ''
  );
  v_signed_at timestamptz := now();
begin
  if length(v_name) < 3 then
    raise exception 'Type your full legal name to sign.';
  end if;

  select *
  into v_agreement
  from public.tenancy_agreements
  where id = p_agreement_id
    and unit_id = p_unit_id
  for update;

  if not found then
    raise exception 'No tenancy agreement was found for this unit.';
  end if;

  if v_agreement.status = 'signed' then
    return jsonb_build_object(
      'id', v_agreement.id,
      'status', 'signed',
      'signature_name', v_agreement.signature_name,
      'signed_at', v_agreement.signed_at,
      'already_signed', true
    );
  end if;

  update public.tenancy_agreements
  set status = 'signed',
      signature_name = v_name,
      tenant_id_number = coalesce(v_id, tenant_id_number),
      signed_at = v_signed_at
  where id = v_agreement.id
  returning * into v_agreement;

  return jsonb_build_object(
    'id', v_agreement.id,
    'status', 'signed',
    'signature_name', v_agreement.signature_name,
    'signed_at', v_agreement.signed_at,
    'already_signed', false
  );
end;
$$;

revoke all on function public.sign_tenancy_agreement(text, text, text, text) from public;
grant execute on function public.sign_tenancy_agreement(text, text, text, text)
  to anon, authenticated;
