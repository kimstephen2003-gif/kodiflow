-- Stage 4: 2-way repair status tracking.
-- Adds the caretaker acknowledgment fields used by the dashboard and lets the
-- zero-login tenant portal read repair tickets for the unit it is viewing.
-- Safe to run more than once.
--
-- Privacy note: like the tenant payment policies in stage 3, repair rows are
-- readable by the anon role so the phone-keyed portal can show live status.
-- No auth secrets live in this table.

-- ---------------------------------------------------------------------------
-- Acknowledgment + caretaker response fields
-- ---------------------------------------------------------------------------
alter table public.maintenance_tickets
  add column if not exists acknowledged_by text,
  add column if not exists acknowledged_at timestamptz,
  add column if not exists staff_note text;

create index if not exists maintenance_tickets_unit_id_idx
  on public.maintenance_tickets (unit_id);

-- ---------------------------------------------------------------------------
-- Read access for the tenant portal tracker (anon only)
-- ---------------------------------------------------------------------------
grant select on public.maintenance_tickets to anon;

drop policy if exists "Tenant portal reads repairs" on public.maintenance_tickets;
create policy "Tenant portal reads repairs"
  on public.maintenance_tickets for select
  to anon
  using (true);
