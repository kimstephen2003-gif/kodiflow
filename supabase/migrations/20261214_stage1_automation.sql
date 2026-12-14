-- Stage 1A: automatic monthly billing rollover, structured physical address,
-- per-building settlement settings, and tenant KYC / deposit vault fields.
-- Safe to run more than once.

-- ---------------------------------------------------------------------------
-- Properties: physical address, recurring charges, settlement, billing period
-- ---------------------------------------------------------------------------
alter table public.properties add column if not exists plot_or_building_no text;
alter table public.properties add column if not exists street_or_road text;
alter table public.properties add column if not exists area_or_estate text;
alter table public.properties add column if not exists town_and_county text;
alter table public.properties add column if not exists contact_phone text;
alter table public.properties add column if not exists custom_recurring_charges jsonb not null default '[]'::jsonb;
alter table public.properties add column if not exists settlement_type text not null default 'paybill';
alter table public.properties add column if not exists paying_bank text;
alter table public.properties add column if not exists account_or_shortcode text;
alter table public.properties add column if not exists late_penalty_percent numeric not null default 0;
alter table public.properties add column if not exists current_billing_period text;

-- Backfill the billing period for existing rows without triggering a rollover.
update public.properties
set current_billing_period = to_char(now(), 'YYYY-MM')
where current_billing_period is null or current_billing_period = '';

create index if not exists properties_current_billing_period_idx
  on public.properties (current_billing_period);

-- ---------------------------------------------------------------------------
-- Units: KYC, deposit vault, matching fields and opening balance
-- ---------------------------------------------------------------------------
alter table public.units add column if not exists security_deposit_held numeric not null default 0;
alter table public.units add column if not exists national_id text;
alter table public.units add column if not exists kra_pin text;
alter table public.units add column if not exists tenant_doc_url text;
alter table public.units add column if not exists secondary_phones jsonb not null default '[]'::jsonb;
alter table public.units add column if not exists bank_payer_name text;
alter table public.units add column if not exists opening_balance numeric not null default 0;

-- ---------------------------------------------------------------------------
-- Idempotent monthly rollover
-- ---------------------------------------------------------------------------
create or replace function public.run_monthly_billing_rollover()
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  v_period text := to_char(now(), 'YYYY-MM');
  v_rolled_at timestamptz := now();
  v_property record;
  v_unit record;
  v_custom numeric;
  v_charges numeric;
  v_balance numeric;
  v_count integer := 0;
begin
  for v_property in
    select *
    from public.properties p
    where coalesce(p.current_billing_period, '') <> ''
      and p.current_billing_period < v_period
      and exists (
        select 1
        from public.units u
        where u.property_id = p.id and u.status = 'occupied'
      )
  loop
    select coalesce(sum((charge ->> 'amount')::numeric), 0)
      into v_custom
      from jsonb_array_elements(
        coalesce(v_property.custom_recurring_charges, '[]'::jsonb)
      ) as charge;

    for v_unit in
      select *
      from public.units u
      where u.property_id = v_property.id and u.status = 'occupied'
    loop
      v_charges :=
        coalesce(v_unit.rent_amount, 0)
        + coalesce(v_property.garbage_fee_monthly, 0)
        + coalesce(v_custom, 0);

      -- Positive balance becomes arrears; a negative balance is kept as a credit.
      v_balance :=
        coalesce(v_unit.arrears, 0)
        + v_charges
        - coalesce(v_unit.amount_paid, 0);

      update public.units
      set arrears = case when v_balance >= 0 then v_balance else 0 end,
          opening_balance = case
            when v_balance >= 0 then 0
            else coalesce(opening_balance, 0) + v_balance
          end,
          water_meter_previous = water_meter_current,
          electricity_meter_previous = electricity_meter_current,
          amount_paid = 0
      where id = v_unit.id;
    end loop;

    update public.properties
    set current_billing_period = v_period,
        billing_cycle_started_at = v_rolled_at
    where id = v_property.id;

    v_count := v_count + 1;
  end loop;

  return v_count;
end;
$$;

-- ---------------------------------------------------------------------------
-- Schedule on the 1st of every month at 00:00 (pg_cron)
-- ---------------------------------------------------------------------------
create extension if not exists pg_cron;

do $$
begin
  if exists (select 1 from cron.job where jobname = 'kodiflow-monthly-rollover') then
    perform cron.unschedule('kodiflow-monthly-rollover');
  end if;

  perform cron.schedule(
    'kodiflow-monthly-rollover',
    '0 0 1 * *',
    'select public.run_monthly_billing_rollover();'
  );
end;
$$;
