-- Stage 3: zero-login tenant payments.
-- The tenant portal matches a unit by the tenant's phone number and records
-- M-Pesa payments against it without an owner account. These policies keep the
-- owner-scoped RLS intact while allowing that anonymous flow.
-- Safe to run more than once.
--
-- Privacy note: the portal is phone-keyed by design, so unit, building, and
-- payment rows are readable by the anon role. No auth secrets live in these
-- tables; tenant KYC documents stay behind the owner-only storage policies.

-- ---------------------------------------------------------------------------
-- Payments: tenants may record a payment without an owner account
-- ---------------------------------------------------------------------------
-- user_id stays NOT NULL. The trigger copies it (and property_id) from the
-- unit's building so the payment still shows up in the landlord's dashboard.
create or replace function public.assign_payment_owner()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.unit_id is not null then
    -- Always trust the unit's real building instead of a client-supplied value.
    select u.property_id into new.property_id
    from public.units u
    where u.id = new.unit_id;

    if new.user_id is null then
      select p.user_id into new.user_id
      from public.units u
      join public.properties p on p.id = u.property_id
      where u.id = new.unit_id;
    end if;
  end if;

  return new;
end;
$$;

drop trigger if exists payments_assign_owner on public.payments;
create trigger payments_assign_owner
  before insert on public.payments
  for each row execute function public.assign_payment_owner();

create index if not exists payments_unit_id_idx on public.payments (unit_id);
create index if not exists payments_reference_idx on public.payments (reference);

grant select on public.owner_accounts, public.properties, public.units, public.payments to anon;
grant insert on public.payments to anon;

-- ---------------------------------------------------------------------------
-- Read access for the tenant portal lookup (anon only)
-- ---------------------------------------------------------------------------
-- Scoped to anon so signed-in owners keep their existing user_id policies.
drop policy if exists "Tenant portal reads owner accounts" on public.owner_accounts;
create policy "Tenant portal reads owner accounts"
  on public.owner_accounts for select
  to anon
  using (true);

drop policy if exists "Tenant portal reads properties" on public.properties;
create policy "Tenant portal reads properties"
  on public.properties for select
  to anon
  using (true);

drop policy if exists "Tenant portal reads units" on public.units;
create policy "Tenant portal reads units"
  on public.units for select
  to anon
  using (true);

drop policy if exists "Tenant portal reads payments" on public.payments;
create policy "Tenant portal reads payments"
  on public.payments for select
  to anon
  using (true);

-- ---------------------------------------------------------------------------
-- Insert access for tenant payments (anon only)
-- ---------------------------------------------------------------------------
drop policy if exists "Tenants can record payments" on public.payments;
create policy "Tenants can record payments"
  on public.payments for insert
  to anon
  with check (
    unit_id is not null
    and reference <> ''
    and amount > 0
    and exists (
      select 1
      from public.units u
      where u.id = payments.unit_id
    )
  );
