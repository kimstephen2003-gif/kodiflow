-- KodiFlow Supabase schema
-- Run this in the Supabase SQL editor before using owner accounts.
-- Text primary keys keep the same ids across the local demo and cloud data.

create table if not exists public.owner_accounts (
  id text primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  name text not null,
  portfolio_name text,
  owner_name text,
  owner_email text,
  phone text,
  location text,
  plan text not null default 'starter',
  created_at timestamptz not null default now()
);

create table if not exists public.properties (
  id text primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  owner_account_id text not null references public.owner_accounts (id) on delete cascade,
  name text not null,
  location text,
  address text,
  water_rate_per_cubic_meter numeric not null default 150,
  electricity_billing_mode text not null default 'metered',
  electricity_rate_per_kwh numeric,
  fixed_electricity_fee numeric,
  garbage_fee_monthly numeric not null default 0,
  monthly_trends jsonb not null default '[]'::jsonb,
  billing_cycle_started_at timestamptz,
  created_at timestamptz not null default now()
);

create table if not exists public.units (
  id text primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  property_id text not null references public.properties (id) on delete cascade,
  unit_number text not null,
  floor integer,
  type text,
  rent_amount numeric not null default 0,
  status text not null default 'vacant',
  tenant_name text,
  tenant_phone text,
  move_in_date date,
  deposit_amount numeric not null default 0,
  water_meter_previous numeric not null default 0,
  water_meter_current numeric not null default 0,
  electricity_meter_previous numeric not null default 0,
  electricity_meter_current numeric not null default 0,
  meter_photo_verified boolean not null default false,
  meter_reading_at timestamptz,
  amount_paid numeric not null default 0,
  arrears numeric not null default 0,
  created_at timestamptz not null default now()
);

create table if not exists public.payments (
  id text primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  unit_id text not null references public.units (id) on delete cascade,
  property_id text references public.properties (id) on delete cascade,
  amount numeric not null,
  reference text not null,
  method text not null default 'M-Pesa',
  paid_at timestamptz not null default now(),
  recorded_by text,
  created_at timestamptz not null default now()
);

create table if not exists public.expenses (
  id text primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  property_id text not null references public.properties (id) on delete cascade,
  unit_id text references public.units (id) on delete set null,
  unit_number text,
  category text not null,
  description text not null,
  amount numeric not null,
  spent_at timestamptz not null default now(),
  vendor text,
  receipt_attached boolean not null default false,
  created_at timestamptz not null default now()
);

create index if not exists owner_accounts_user_id_idx on public.owner_accounts (user_id);
create index if not exists properties_owner_account_id_idx on public.properties (owner_account_id);
create index if not exists units_property_id_idx on public.units (property_id);
create index if not exists payments_property_id_idx on public.payments (property_id);
create index if not exists expenses_property_id_idx on public.expenses (property_id);

-- Unit floor for existing deployments created before floor support.
alter table public.units add column if not exists floor integer;

-- Billing cycle rollover support for existing deployments.
alter table public.units add column if not exists arrears numeric not null default 0;
alter table public.properties add column if not exists billing_cycle_started_at timestamptz;

-- Owner branding for multi-owner workspaces.
alter table public.properties add column if not exists owner_id uuid;
alter table public.properties add column if not exists owner_name text;

alter table public.owner_accounts enable row level security;
alter table public.properties enable row level security;
alter table public.units enable row level security;
alter table public.payments enable row level security;
alter table public.expenses enable row level security;

drop policy if exists "Owners manage their accounts" on public.owner_accounts;
create policy "Owners manage their accounts"
  on public.owner_accounts for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "Owners manage their properties" on public.properties;
create policy "Owners manage their properties"
  on public.properties for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "Owners manage their units" on public.units;
create policy "Owners manage their units"
  on public.units for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "Owners manage their payments" on public.payments;
create policy "Owners manage their payments"
  on public.payments for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "Owners manage their expenses" on public.expenses;
create policy "Owners manage their expenses"
  on public.expenses for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);
