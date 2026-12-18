-- Pre-launch RLS and privacy audit.
-- Hardens every app table that exists in this project and prints a read-only
-- verification report. It never drops a table or RPC, never changes a function
-- signature, and never deletes rows.
-- Safe to run more than once.

-- ---------------------------------------------------------------------------
-- 1. Enable RLS and remove every direct anon table grant.
-- Public pages must read through SECURITY DEFINER RPCs
-- (get_public_vacant_units, get_public_vacant_unit_photos,
-- submit_rental_application, get_tenant_move_out_settlement, tenant portal).
-- ---------------------------------------------------------------------------
do $$
declare
  v_table text;
  v_column text;
  v_tables text[] := array[
    'owner_accounts',
    'properties',
    'units',
    'payments',
    'expenses',
    'property_expenses',
    'utility_bills',
    'master_utility_bills',
    'billing_rollovers',
    'tenancy_agreements',
    'move_out_settlements',
    'rental_applications',
    'repair_requests',
    'maintenance_tickets',
    'unit_photos',
    'caretaker_staff',
    'activity_audit_logs',
    'tenant_accounts',
    'mpesa_stk_requests'
  ];
begin
  foreach v_table in array v_tables loop
    if to_regclass(format('public.%I', v_table)) is null then
      raise notice 'RLS audit: public.% does not exist, skipped', v_table;
      continue;
    end if;

    execute format('alter table public.%I enable row level security', v_table);
    execute format('revoke all on table public.%I from anon', v_table);

    -- Column-level grants (for example the tenant portal agreement columns)
    -- survive a table-level revoke, so clear them too.
    for v_column in
      select column_name
      from information_schema.columns
      where table_schema = 'public'
        and table_name = v_table
    loop
      execute format(
        'revoke select (%1$I), insert (%1$I), update (%1$I), references (%1$I) on table public.%2$I from anon',
        v_column,
        v_table
      );
    end loop;

    raise notice 'RLS audit: RLS enabled and anon revoked on public.%', v_table;
  end loop;
end $$;

-- ---------------------------------------------------------------------------
-- 2. Report SECURITY DEFINER functions without an explicit search_path.
-- Nothing is patched here: changing a function body is riskier than reporting
-- it before launch.
-- ---------------------------------------------------------------------------
do $$
declare
  v_function record;
  v_count integer := 0;
begin
  for v_function in
    select
      p.oid::regprocedure as signature
    from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public'
      and p.prosecdef
      and not exists (
        select 1
        from unnest(coalesce(p.proconfig, array[]::text[])) as setting
        where setting like 'search_path=%'
      )
    order by 1
  loop
    v_count := v_count + 1;
    raise notice 'SECURITY DEFINER without explicit search_path: %', v_function.signature;
  end loop;

  if v_count = 0 then
    raise notice 'All public SECURITY DEFINER functions set search_path explicitly.';
  end if;
end $$;

notify pgrst, 'reload schema';

-- ---------------------------------------------------------------------------
-- READ-ONLY VERIFICATION
-- Every statement below only reads catalog or count data. There are no
-- deletes, updates or inserts in this section.
-- ---------------------------------------------------------------------------

-- V1. RLS status for every public table (expect true everywhere).
select
  c.relname as table_name,
  c.relrowsecurity as rls_enabled
from pg_class c
join pg_namespace n on n.oid = c.relnamespace
where n.nspname = 'public'
  and c.relkind = 'r'
order by c.relname;

-- V2. Remaining direct table grants for anon (expect zero rows).
select
  table_name,
  privilege_type
from information_schema.role_table_grants
where table_schema = 'public'
  and grantee = 'anon'
order by table_name, privilege_type;

-- V2b. Remaining column-level grants for anon (expect zero rows).
select
  table_name,
  column_name,
  privilege_type
from information_schema.column_privileges
where table_schema = 'public'
  and grantee = 'anon'
order by table_name, column_name, privilege_type;

-- V3. SECURITY DEFINER functions in public without an explicit search_path
-- (expect zero rows).
select
  p.oid::regprocedure as function_signature
from pg_proc p
join pg_namespace n on n.oid = p.pronamespace
where n.nspname = 'public'
  and p.prosecdef
  and not exists (
    select 1
    from unnest(coalesce(p.proconfig, array[]::text[])) as setting
    where setting like 'search_path=%'
  )
order by 1;

-- V4. Potential test data and duplicate payment references for manual review.
-- Read-only: the block only runs SELECT statements and raises notices, and it
-- never deletes or updates a row. Missing tables or columns are skipped so the
-- audit can run on a partially migrated database without aborting.
do $$
declare
  v_test_applications bigint := 0;
  v_duplicate_references bigint := 0;
  v_duplicate_rows bigint := 0;
  v_row record;
begin
  if to_regclass('public.rental_applications') is not null then
    execute $query$
      select count(*)
      from public.rental_applications
      where coalesce(applicant_name, '') ilike '%test%'
         or coalesce(applicant_phone, '') ilike '%test%'
         or coalesce(applicant_email, '') ilike '%test%'
         or coalesce(notes, '') ilike '%test%'
    $query$ into v_test_applications;
  end if;

  if to_regclass('public.payments') is not null
     and exists (
       select 1
       from information_schema.columns
       where table_schema = 'public'
         and table_name = 'payments'
         and column_name = 'reference'
     ) then
    for v_row in execute $query$
      select reference, count(*) as duplicate_rows
      from public.payments
      where reference is not null
        and btrim(reference) <> ''
      group by reference
      having count(*) > 1
      order by duplicate_rows desc, reference
    $query$
    loop
      v_duplicate_references := v_duplicate_references + 1;
      v_duplicate_rows := v_duplicate_rows + v_row.duplicate_rows;
      raise notice 'Duplicate payment reference %: % rows',
        v_row.reference, v_row.duplicate_rows;
    end loop;
  end if;

  raise notice 'Read-only review: % test rental applications, % duplicate payment references (% rows).',
    v_test_applications, v_duplicate_references, v_duplicate_rows;
end $$;
