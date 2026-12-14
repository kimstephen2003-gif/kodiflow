-- Stage 3: named caretaker staff, field PIN gate, and accountability audit trail.
-- Safe to run more than once.

-- ---------------------------------------------------------------------------
-- Named caretaker staff (per building, 4-digit field PIN)
-- ---------------------------------------------------------------------------
create table if not exists public.caretaker_staff (
  id uuid primary key,
  user_id uuid references auth.users (id) on delete cascade,
  property_id text not null references public.properties (id) on delete cascade,
  full_name text not null,
  phone text,
  access_pin text not null,
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

create index if not exists caretaker_staff_property_id_idx
  on public.caretaker_staff (property_id);

alter table public.caretaker_staff enable row level security;

drop policy if exists "Owners manage caretaker staff" on public.caretaker_staff;
create policy "Owners manage caretaker staff"
  on public.caretaker_staff for all
  to authenticated
  using (
    exists (
      select 1
      from public.properties p
      where p.id = caretaker_staff.property_id
        and p.user_id = auth.uid()
    )
  )
  with check (
    exists (
      select 1
      from public.properties p
      where p.id = caretaker_staff.property_id
        and p.user_id = auth.uid()
    )
  );

-- ---------------------------------------------------------------------------
-- Activity audit trail (meter sheets, repairs, payments, unit changes)
-- ---------------------------------------------------------------------------
create table if not exists public.activity_audit_logs (
  id uuid primary key,
  user_id uuid references auth.users (id) on delete set null,
  property_id text not null references public.properties (id) on delete cascade,
  unit_id text,
  unit_code text,
  actor_name text not null,
  actor_role text not null default 'landlord',
  action_type text not null,
  summary text not null,
  created_at timestamptz not null default now()
);

create index if not exists activity_audit_logs_property_idx
  on public.activity_audit_logs (property_id, created_at desc);

alter table public.activity_audit_logs enable row level security;

drop policy if exists "Owners read their audit trail" on public.activity_audit_logs;
create policy "Owners read their audit trail"
  on public.activity_audit_logs for select
  to authenticated
  using (
    exists (
      select 1
      from public.properties p
      where p.id = activity_audit_logs.property_id
        and p.user_id = auth.uid()
    )
  );

drop policy if exists "Owners and caretakers write audit entries" on public.activity_audit_logs;
create policy "Owners and caretakers write audit entries"
  on public.activity_audit_logs for insert
  to authenticated
  with check (
    exists (
      select 1
      from public.properties p
      where p.id = activity_audit_logs.property_id
        and p.user_id = auth.uid()
    )
  );
