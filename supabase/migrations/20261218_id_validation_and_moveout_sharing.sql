-- Strict ID number validation and tenant-facing move-out statement sharing.
-- Recreates the two RPCs that accept a National ID with a digits-only guard,
-- adds the tenant-review columns to move_out_settlements, and exposes two
-- security-definer RPCs for the phone-keyed tenant portal.
-- Safe to run more than once.

-- ---------------------------------------------------------------------------
-- Rental application: exact same parameter list, id::text = p_unit_id kept
-- ---------------------------------------------------------------------------
create or replace function public.submit_rental_application(
  p_unit_id text,
  p_applicant_name text,
  p_applicant_phone text,
  p_applicant_email text default null,
  p_id_number text default null,
  p_occupation text default null,
  p_preferred_move_in date default null,
  p_occupants integer default 1,
  p_notes text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_unit public.units%rowtype;
  v_property_name text;
  v_application_id uuid := gen_random_uuid();
  v_name text := btrim(coalesce(p_applicant_name, ''));
  v_phone text := btrim(coalesce(p_applicant_phone, ''));
  v_id text := btrim(coalesce(p_id_number, ''));
  v_occupants integer := least(50, greatest(1, coalesce(p_occupants, 1)));
begin
  if length(v_name) < 2 then
    raise exception 'Enter the applicant full name.';
  end if;

  if length(regexp_replace(v_phone, '[^0-9]', '', 'g')) < 9 then
    raise exception 'Enter a valid applicant phone number.';
  end if;

  if v_id <> '' then
    if v_id ~ '[^0-9]' then
      raise exception 'ID number must contain digits only (no letters or symbols).';
    end if;

    if length(v_id) < 6 or length(v_id) > 10 then
      raise exception 'Enter a valid ID number (6 to 10 digits).';
    end if;
  end if;

  select *
  into v_unit
  from public.units
  where id::text = p_unit_id;

  if not found then
    raise exception 'Unit not found.';
  end if;

  if lower(coalesce(v_unit.status, '')) <> 'vacant' then
    raise exception 'This unit is no longer available.';
  end if;

  if v_unit.user_id is null then
    raise exception 'This unit is not linked to an owner yet.';
  end if;

  select name into v_property_name
  from public.properties
  where id = v_unit.property_id;

  insert into public.rental_applications (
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
  ) values (
    v_application_id,
    v_unit.id::text,
    v_unit.user_id::text,
    v_property_name,
    v_unit.unit_number,
    left(v_name, 120),
    left(v_phone, 32),
    nullif(left(btrim(coalesce(p_applicant_email, '')), 160), ''),
    nullif(left(v_id, 40), ''),
    nullif(left(btrim(coalesce(p_occupation, '')), 80), ''),
    p_preferred_move_in,
    v_occupants,
    nullif(left(btrim(coalesce(p_notes, '')), 1000), ''),
    'pending'
  );

  return jsonb_build_object('id', v_application_id, 'status', 'pending');
end;
$$;

revoke all on function public.submit_rental_application(text, text, text, text, text, text, date, integer, text) from public;
grant execute on function public.submit_rental_application(text, text, text, text, text, text, date, integer, text)
  to anon, authenticated;

-- ---------------------------------------------------------------------------
-- Tenancy signature: exact same parameter list, digits-only ID guard
-- ---------------------------------------------------------------------------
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
  v_raw_id text := btrim(coalesce(p_tenant_id_number, ''));
  v_id text := nullif(v_raw_id, '');
  v_signed_at timestamptz := now();
begin
  if length(v_name) < 3 then
    raise exception 'Type your full legal name to sign.';
  end if;

  if v_raw_id <> '' then
    if v_raw_id ~ '[^0-9]' then
      raise exception 'ID number must contain digits only (no letters or symbols).';
    end if;

    if length(v_raw_id) < 6 or length(v_raw_id) > 10 then
      raise exception 'Enter a valid ID number (6 to 10 digits).';
    end if;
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

-- ---------------------------------------------------------------------------
-- Move-out sharing columns (anon still has NO direct select on this table)
-- ---------------------------------------------------------------------------
alter table public.move_out_settlements
  add column if not exists sent_to_tenant_at timestamptz,
  add column if not exists tenant_acknowledged_at timestamptz,
  add column if not exists tenant_acknowledged_name text,
  add column if not exists tenant_note text;

revoke all on public.move_out_settlements from anon;
grant select, insert, update, delete on public.move_out_settlements to authenticated;

-- ---------------------------------------------------------------------------
-- Tenant portal: read the latest sent statement for a unit
-- ---------------------------------------------------------------------------
create or replace function public.get_tenant_move_out_settlement(
  p_unit_id text,
  p_tenant_phone text default null
)
returns table (
  id text,
  unit_id text,
  property_name text,
  unit_label text,
  tenant_name text,
  tenant_phone text,
  move_out_date date,
  security_deposit numeric,
  opening_water_reading numeric,
  closing_water_reading numeric,
  opening_kplc_reading numeric,
  closing_kplc_reading numeric,
  arrears_deduction numeric,
  utility_deduction numeric,
  damage_deduction numeric,
  cleaning_deduction numeric,
  deduction_notes text,
  total_deductions numeric,
  net_refund numeric,
  checklist jsonb,
  status text,
  sent_to_tenant_at timestamptz,
  tenant_acknowledged_at timestamptz,
  tenant_acknowledged_name text,
  tenant_note text,
  created_at timestamptz,
  updated_at timestamptz
)
language sql
security definer
stable
set search_path = public
as $$
  select
    s.id::text as id,
    s.unit_id::text as unit_id,
    coalesce(s.property_name, '')::text as property_name,
    coalesce(s.unit_label, '')::text as unit_label,
    coalesce(s.tenant_name, '')::text as tenant_name,
    coalesce(s.tenant_phone, '')::text as tenant_phone,
    s.move_out_date::date as move_out_date,
    coalesce(s.security_deposit, 0)::numeric as security_deposit,
    coalesce(s.opening_water_reading, 0)::numeric as opening_water_reading,
    coalesce(s.closing_water_reading, 0)::numeric as closing_water_reading,
    coalesce(s.opening_kplc_reading, 0)::numeric as opening_kplc_reading,
    coalesce(s.closing_kplc_reading, 0)::numeric as closing_kplc_reading,
    coalesce(s.arrears_deduction, 0)::numeric as arrears_deduction,
    coalesce(s.utility_deduction, 0)::numeric as utility_deduction,
    coalesce(s.damage_deduction, 0)::numeric as damage_deduction,
    coalesce(s.cleaning_deduction, 0)::numeric as cleaning_deduction,
    coalesce(s.deduction_notes, '')::text as deduction_notes,
    coalesce(s.total_deductions, 0)::numeric as total_deductions,
    coalesce(s.net_refund, 0)::numeric as net_refund,
    coalesce(s.checklist, '[]'::jsonb)::jsonb as checklist,
    coalesce(s.status, 'draft')::text as status,
    s.sent_to_tenant_at::timestamptz as sent_to_tenant_at,
    s.tenant_acknowledged_at::timestamptz as tenant_acknowledged_at,
    coalesce(s.tenant_acknowledged_name, '')::text as tenant_acknowledged_name,
    coalesce(s.tenant_note, '')::text as tenant_note,
    s.created_at::timestamptz as created_at,
    s.updated_at::timestamptz as updated_at
  from public.move_out_settlements s
  where s.unit_id::text = p_unit_id
    and s.sent_to_tenant_at is not null
    and (
      nullif(regexp_replace(coalesce(p_tenant_phone, ''), '[^0-9]', '', 'g'), '') is null
      or nullif(regexp_replace(coalesce(s.tenant_phone, ''), '[^0-9]', '', 'g'), '') is null
      or right(regexp_replace(s.tenant_phone, '[^0-9]', '', 'g'), 9)
        = right(regexp_replace(p_tenant_phone, '[^0-9]', '', 'g'), 9)
    )
  order by s.updated_at desc nulls last, s.created_at desc nulls last
  limit 1;
$$;

revoke all on function public.get_tenant_move_out_settlement(text, text) from public;
grant execute on function public.get_tenant_move_out_settlement(text, text)
  to anon, authenticated;

-- ---------------------------------------------------------------------------
-- Tenant acknowledgment
-- ---------------------------------------------------------------------------
create or replace function public.acknowledge_move_out_settlement(
  p_settlement_id uuid,
  p_unit_id text,
  p_acknowledged_name text,
  p_tenant_note text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_settlement public.move_out_settlements%rowtype;
  v_name text := btrim(coalesce(p_acknowledged_name, ''));
begin
  if length(v_name) < 2 then
    raise exception 'Enter your full legal name to acknowledge the statement.';
  end if;

  select *
  into v_settlement
  from public.move_out_settlements
  where id = p_settlement_id
    and unit_id::text = p_unit_id
    and sent_to_tenant_at is not null
  for update;

  if not found then
    raise exception 'No sent move-out statement was found for this unit.';
  end if;

  update public.move_out_settlements
  set tenant_acknowledged_at = now(),
      tenant_acknowledged_name = left(v_name, 120),
      tenant_note = nullif(left(btrim(coalesce(p_tenant_note, '')), 1000), ''),
      status = case
        when status = 'completed' then 'completed'
        else 'acknowledged'
      end,
      updated_at = now()
  where id = v_settlement.id
  returning * into v_settlement;

  return to_jsonb(v_settlement);
end;
$$;

revoke all on function public.acknowledge_move_out_settlement(uuid, text, text, text) from public;
grant execute on function public.acknowledge_move_out_settlement(uuid, text, text, text)
  to anon, authenticated;

notify pgrst, 'reload schema';
