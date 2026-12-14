-- Stage 2: zero-login tenant portal, maintenance tickets, and M-Pesa STK requests.
-- Safe to run more than once.

-- ---------------------------------------------------------------------------
-- Maintenance tickets (tenant -> landlord / caretaker queue)
-- ---------------------------------------------------------------------------
create table if not exists public.maintenance_tickets (
  id text primary key,
  user_id uuid references auth.users (id) on delete set null,
  property_id text not null references public.properties (id) on delete cascade,
  unit_id text references public.units (id) on delete cascade,
  unit_code text not null,
  tenant_name text,
  category text not null default 'other',
  description text not null,
  photo_url text,
  status text not null default 'open',
  repair_cost numeric,
  created_at timestamptz not null default now(),
  resolved_at timestamptz
);

create index if not exists maintenance_tickets_property_id_idx
  on public.maintenance_tickets (property_id);
create index if not exists maintenance_tickets_status_idx
  on public.maintenance_tickets (status);

alter table public.maintenance_tickets enable row level security;

-- Tenants use the portal without an account, so anonymous inserts are allowed.
drop policy if exists "Tenants can report repairs" on public.maintenance_tickets;
create policy "Tenants can report repairs"
  on public.maintenance_tickets for insert
  to anon, authenticated
  with check (true);

drop policy if exists "Owners can read repairs" on public.maintenance_tickets;
create policy "Owners can read repairs"
  on public.maintenance_tickets for select
  to authenticated
  using (
    exists (
      select 1
      from public.properties p
      where p.id = maintenance_tickets.property_id
        and p.user_id = auth.uid()
    )
  );

drop policy if exists "Owners can update repairs" on public.maintenance_tickets;
create policy "Owners can update repairs"
  on public.maintenance_tickets for update
  to authenticated
  using (
    exists (
      select 1
      from public.properties p
      where p.id = maintenance_tickets.property_id
        and p.user_id = auth.uid()
    )
  )
  with check (true);

-- ---------------------------------------------------------------------------
-- M-Pesa STK Push requests (written by the edge functions, service role only)
-- ---------------------------------------------------------------------------
create table if not exists public.mpesa_stk_requests (
  id text primary key,
  checkout_request_id text unique,
  merchant_request_id text,
  unit_id text references public.units (id) on delete cascade,
  unit_code text,
  phone text,
  amount numeric,
  payer_name text,
  status text not null default 'pending',
  mpesa_receipt text,
  result_desc text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists mpesa_stk_requests_checkout_idx
  on public.mpesa_stk_requests (checkout_request_id);
create index if not exists mpesa_stk_requests_unit_idx
  on public.mpesa_stk_requests (unit_id);

alter table public.mpesa_stk_requests enable row level security;

-- No client policies: the STK push and callback edge functions use the service role.
-- Owners can still read their own building's requests through the dashboard once a
-- policy is added, e.g. by joining units -> properties -> owner_accounts.
