-- Idempotent monthly billing rollover.
-- One marker row per owner and billing period ('YYYY-MM'). The rollover
-- function claims the period first, so running it twice for the same month
-- never double-bills rent or double-carries arrears.
-- Safe to run more than once.

create table if not exists public.billing_rollovers (
  id uuid primary key default gen_random_uuid(),
  user_id text not null,
  billing_period text not null,
  units_rolled integer not null default 0,
  total_arrears_carried numeric not null default 0,
  ran_at timestamptz not null default now(),
  unique (user_id, billing_period)
);

alter table public.billing_rollovers enable row level security;

revoke all on public.billing_rollovers from anon;
grant select, insert, update, delete on public.billing_rollovers to authenticated;

drop policy if exists "Owners manage billing rollovers" on public.billing_rollovers;
create policy "Owners manage billing rollovers"
  on public.billing_rollovers for all
  to authenticated
  using (auth.uid()::text = user_id::text)
  with check (auth.uid()::text = user_id::text);

-- ---------------------------------------------------------------------------
-- Rollover
-- Claims (user_id, billing_period) in billing_rollovers before touching any
-- unit. A second call for the same month returns the recorded result and does
-- nothing. Buildings already at the target period are skipped, so a rollover
-- started from another screen can never carry the same balance twice.
--
-- Called by a signed-in owner it rolls that owner only. Called without a JWT
-- (pg_cron / service role) it rolls every owner with units.
-- ---------------------------------------------------------------------------
create or replace function public.run_monthly_billing_rollover(
  p_target_period text default to_char(current_date, 'YYYY-MM')
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_owner_ids text[];
  v_owner text;
  v_marker_id uuid;
  v_existing public.billing_rollovers%rowtype;
  v_units_total integer := 0;
  v_arrears_total numeric := 0;
  v_owners_seen integer := 0;
  v_owners_rolled integer := 0;
  v_latest timestamptz;
  v_unit record;
  v_billed numeric;
  v_paid numeric;
  v_opening_credit numeric;
  v_raw numeric;
  v_owner_units integer;
  v_owner_arrears numeric;
begin
  if p_target_period is null or p_target_period !~ '^[0-9]{4}-[0-9]{2}$' then
    raise exception 'Choose a valid billing period (YYYY-MM).';
  end if;

  if auth.uid() is not null then
    v_owner_ids := array[auth.uid()::text];
  else
    select coalesce(array_agg(distinct u.user_id::text), '{}')
    into v_owner_ids
    from public.units u
    where u.user_id is not null;
  end if;

  foreach v_owner in array v_owner_ids loop
    v_owners_seen := v_owners_seen + 1;
    v_marker_id := null;

    insert into public.billing_rollovers (user_id, billing_period)
    values (v_owner, p_target_period)
    on conflict (user_id, billing_period) do nothing
    returning id into v_marker_id;

    if v_marker_id is null then
      select * into v_existing
      from public.billing_rollovers
      where user_id = v_owner
        and billing_period = p_target_period;

      v_units_total := v_units_total + coalesce(v_existing.units_rolled, 0);
      v_arrears_total := v_arrears_total + coalesce(v_existing.total_arrears_carried, 0);
      v_latest := greatest(coalesce(v_latest, v_existing.ran_at), v_existing.ran_at);
      continue;
    end if;

    v_owner_units := 0;
    v_owner_arrears := 0;

    -- Same line items as the client billing: rent, water, KPLC, garbage,
    -- custom charges and the arrears line, then payments in this cycle.
    for v_unit in
      select
        u.*,
        p.water_rate_per_cubic_meter,
        p.electricity_billing_mode,
        p.electricity_rate_per_kwh,
        p.fixed_electricity_fee,
        p.garbage_fee_monthly,
        p.custom_recurring_charges,
        p.billing_cycle_started_at
      from public.units u
      join public.properties p on p.id = u.property_id
      where u.user_id::text = v_owner
        and lower(coalesce(u.status, '')) = 'occupied'
        and (p.current_billing_period is null or p.current_billing_period < p_target_period)
      order by u.id
    loop
      v_billed :=
        greatest(0, round(coalesce(v_unit.rent_amount, 0)))
        + case
            when coalesce(v_unit.water_meter_current, 0)
              - coalesce(v_unit.water_meter_previous, 0) > 0
              then greatest(0, round(
                (v_unit.water_meter_current - v_unit.water_meter_previous)
                * coalesce(v_unit.water_rate_per_cubic_meter, 0)
              ))
            else 0
          end
        + case
            when lower(coalesce(v_unit.electricity_billing_mode, 'metered')) = 'metered'
              then greatest(0, round(
                greatest(
                  0,
                  coalesce(v_unit.electricity_meter_current, 0)
                  - coalesce(v_unit.electricity_meter_previous, 0)
                ) * coalesce(v_unit.electricity_rate_per_kwh, 0)
              ))
            when lower(coalesce(v_unit.electricity_billing_mode, 'metered')) = 'fixed'
              then greatest(0, round(coalesce(v_unit.fixed_electricity_fee, 0)))
            else 0
          end
        + case
            when coalesce(v_unit.garbage_fee_monthly, 0) > 0
              then greatest(0, round(v_unit.garbage_fee_monthly))
            else 0
          end
        + coalesce((
            select sum(greatest(0, round((entry.elem ->> 'amount')::numeric)))
            from jsonb_array_elements(
              case
                when jsonb_typeof(coalesce(v_unit.custom_recurring_charges::jsonb, '[]'::jsonb)) = 'array'
                  then coalesce(v_unit.custom_recurring_charges::jsonb, '[]'::jsonb)
                else '[]'::jsonb
              end
            ) as entry(elem)
            where (entry.elem ->> 'amount') ~ '^-?[0-9]+(\.[0-9]+)?$'
              and (entry.elem ->> 'amount')::numeric > 0
          ), 0)
        + greatest(0, round(
            coalesce(v_unit.arrears, 0)
            + greatest(0, coalesce(v_unit.opening_balance, 0))
          ));

      select coalesce(sum(pa.amount), 0)
      into v_paid
      from public.payments pa
      where pa.unit_id = v_unit.id::text
        and (
          v_unit.billing_cycle_started_at is null
          or pa.paid_at >= v_unit.billing_cycle_started_at
        );

      v_opening_credit := greatest(0, -coalesce(v_unit.opening_balance, 0));
      v_raw := round(v_billed - v_paid - v_opening_credit, 2);

      update public.units
      set arrears = greatest(0, v_raw),
          opening_balance = least(0, v_raw),
          water_meter_previous = coalesce(water_meter_current, water_meter_previous),
          electricity_meter_previous = coalesce(
            electricity_meter_current,
            electricity_meter_previous
          ),
          amount_paid = 0
      where id = v_unit.id;

      v_owner_units := v_owner_units + 1;
      v_owner_arrears := v_owner_arrears + greatest(0, v_raw);
    end loop;

    update public.properties p
    set current_billing_period = p_target_period,
        billing_cycle_started_at = now()
    where p.id in (
        select distinct u.property_id
        from public.units u
        where u.user_id::text = v_owner
          and u.property_id is not null
      )
      and (p.current_billing_period is null or p.current_billing_period < p_target_period);

    update public.billing_rollovers
    set units_rolled = v_owner_units,
        total_arrears_carried = round(v_owner_arrears, 2)
    where id = v_marker_id
    returning * into v_existing;

    v_units_total := v_units_total + v_owner_units;
    v_arrears_total := v_arrears_total + round(v_owner_arrears, 2);
    v_owners_rolled := v_owners_rolled + 1;
    v_latest := greatest(coalesce(v_latest, v_existing.ran_at), v_existing.ran_at);
  end loop;

  return jsonb_build_object(
    'billing_period', p_target_period,
    'already_ran', v_owners_rolled = 0,
    'owners', v_owners_seen,
    'units_rolled', v_units_total,
    'total_arrears_carried', round(v_arrears_total, 2),
    'ran_at', coalesce(v_latest, now())
  );
end;
$$;

revoke all on function public.run_monthly_billing_rollover(text) from public;
grant execute on function public.run_monthly_billing_rollover(text) to authenticated;

-- Optional automatic month-end rollover when the project has pg_cron.
-- Runs on the 1st of each month at 00:05 EAT. pg_cron follows the database
-- timezone, so set it to Africa/Nairobi first for exact EAT timing:
--   alter database postgres set timezone = 'Africa/Nairobi';
-- select cron.schedule(
--   'monthly-billing-rollover',
--   '5 0 1 * *',
--   $$select public.run_monthly_billing_rollover();$$
-- );

notify pgrst, 'reload schema';
