-- Master building utility bills and tenant recovery reconciliation.
-- One row per owner, building and billing period ('YYYY-MM'): the county water,
-- KPLC and garbage contractor bills that the sub-metered tenant billings are
-- reconciled against.
-- Safe to run more than once.

create table if not exists public.master_utility_bills (
  id uuid primary key default gen_random_uuid(),
  user_id text not null,
  property_name text not null,
  billing_period text not null,
  master_water_units numeric not null default 0,
  master_water_cost numeric not null default 0,
  master_kplc_units numeric not null default 0,
  master_kplc_cost numeric not null default 0,
  master_garbage_cost numeric not null default 0,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, property_name, billing_period)
);

alter table public.master_utility_bills enable row level security;

grant select, insert, update, delete on public.master_utility_bills to authenticated;

drop policy if exists "Owners manage master utility bills" on public.master_utility_bills;
create policy "Owners manage master utility bills"
  on public.master_utility_bills for all
  to authenticated
  using (auth.uid()::text = user_id::text)
  with check (auth.uid()::text = user_id::text);

notify pgrst, 'reload schema';
