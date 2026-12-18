-- Move-out and deposit refund settlements.
-- One handover record per move-out: final meter readings, a move-out condition
-- checklist rated against the move-in checklist, itemized deductions and the
-- net deposit refund (or the balance payable by the tenant).
-- Safe to run more than once.

create table if not exists public.move_out_settlements (
  id uuid primary key default gen_random_uuid(),
  unit_id text not null,
  user_id text not null,
  agreement_id uuid,
  property_name text,
  unit_label text,
  tenant_name text not null,
  tenant_phone text,
  move_out_date date not null default current_date,
  security_deposit numeric not null default 0,
  opening_water_reading numeric default 0,
  closing_water_reading numeric default 0,
  opening_kplc_reading numeric default 0,
  closing_kplc_reading numeric default 0,
  arrears_deduction numeric not null default 0,
  utility_deduction numeric not null default 0,
  damage_deduction numeric not null default 0,
  cleaning_deduction numeric not null default 0,
  deduction_notes text,
  total_deductions numeric not null default 0,
  net_refund numeric not null default 0,
  checklist jsonb not null default '[]'::jsonb,
  status text not null default 'draft',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists move_out_settlements_unit_id_idx
  on public.move_out_settlements (unit_id);
create index if not exists move_out_settlements_user_id_idx
  on public.move_out_settlements (user_id);

alter table public.move_out_settlements enable row level security;

grant select, insert, update, delete on public.move_out_settlements to authenticated;

drop policy if exists "Owners manage move-out settlements" on public.move_out_settlements;
create policy "Owners manage move-out settlements"
  on public.move_out_settlements for all
  to authenticated
  using (auth.uid()::text = user_id::text)
  with check (auth.uid()::text = user_id::text);

notify pgrst, 'reload schema';
