-- Property operating expenses for net-profit reporting.
-- One row per owner, building (optional for portfolio-wide costs), unit
-- (optional) and billing period ('YYYY-MM', matching the billing rollover
-- period format used by properties.current_billing_period).
-- Safe to run more than once.

create table if not exists public.property_expenses (
  id uuid primary key default gen_random_uuid(),
  user_id text not null,
  property_id text,
  unit_id text,
  billing_period text not null,
  expense_date date not null default current_date,
  category text not null,
  vendor_name text,
  description text not null,
  amount numeric(12,2) not null check (amount > 0),
  payment_method text not null default 'M-Pesa',
  reference_code text,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists property_expenses_user_period_idx
  on public.property_expenses (user_id, billing_period);

create index if not exists property_expenses_property_period_idx
  on public.property_expenses (property_id, billing_period);

alter table public.property_expenses enable row level security;

revoke all on public.property_expenses from anon;
grant select, insert, update, delete on public.property_expenses to authenticated;

drop policy if exists "Owners manage property expenses" on public.property_expenses;
create policy "Owners manage property expenses"
  on public.property_expenses for all
  to authenticated
  using (auth.uid()::text = user_id::text)
  with check (auth.uid()::text = user_id::text);

-- Keep updated_at honest on every edit.
create or replace function public.touch_property_expense()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists property_expenses_touch on public.property_expenses;
create trigger property_expenses_touch
  before update on public.property_expenses
  for each row execute function public.touch_property_expense();

notify pgrst, 'reload schema';
