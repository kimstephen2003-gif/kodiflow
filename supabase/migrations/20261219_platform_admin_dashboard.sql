-- Platform Admin Dashboard for Keymoney IT Solutions.
-- Adds a server-side admin allowlist, landlord plan/status accounts, an admin
-- audit trail, and the security-definer RPCs the /?admin=1 console reads.
--
-- Safe to run more than once: every object uses IF NOT EXISTS / CREATE OR
-- REPLACE / DROP POLICY IF EXISTS. This file never drops a table, never
-- deletes rows, and never changes an existing owner policy or public RPC.
--
-- Access model:
--   * Only rows in public.platform_admins can call the admin RPCs.
--   * anon can read nothing. Landlords can read only their own account row.
--   * Every admin RPC re-checks public.is_platform_admin() server-side, so a
--     hidden button in the client is never the security boundary.

-- ---------------------------------------------------------------------------
-- 1. Admin allowlist
-- ---------------------------------------------------------------------------
create table if not exists public.platform_admins (
  user_id uuid primary key references auth.users (id) on delete cascade,
  note text,
  created_at timestamptz not null default now()
);

alter table public.platform_admins enable row level security;

-- No client can promote itself: there are no insert, update or delete
-- policies, and the table grants below are select-only.
revoke all on table public.platform_admins from anon, authenticated;
grant select on table public.platform_admins to authenticated;

drop policy if exists "Admins read their own allowlist row" on public.platform_admins;
create policy "Admins read their own allowlist row"
  on public.platform_admins for select
  to authenticated
  using (auth.uid() = user_id);

-- ---------------------------------------------------------------------------
-- 2. Landlord plan and status
-- ---------------------------------------------------------------------------
create table if not exists public.landlord_accounts (
  user_id uuid primary key references auth.users (id) on delete cascade,
  plan text not null default 'free'
    check (plan in ('free', 'starter', 'growth', 'custom')),
  status text not null default 'active'
    check (status in ('active', 'trial', 'pending', 'suspended')),
  max_units integer,
  plan_expires_at date,
  owner_phone text,
  admin_notes text,
  updated_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.landlord_accounts enable row level security;

-- Supabase grants new public tables to anon and authenticated by default.
-- Clear both, then grant select only: all mutations go through the admin RPCs.
revoke all on table public.landlord_accounts from anon, authenticated;
grant select on table public.landlord_accounts to authenticated;

-- ---------------------------------------------------------------------------
-- 3. Admin audit log
-- ---------------------------------------------------------------------------
create table if not exists public.platform_admin_audit_logs (
  id uuid primary key default gen_random_uuid(),
  actor_user_id uuid references auth.users (id) on delete set null,
  target_user_id uuid references auth.users (id) on delete set null,
  action text not null,
  details jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists platform_admin_audit_logs_created_at_idx
  on public.platform_admin_audit_logs (created_at desc);

alter table public.platform_admin_audit_logs enable row level security;

revoke all on table public.platform_admin_audit_logs from anon, authenticated;
grant select on table public.platform_admin_audit_logs to authenticated;

-- ---------------------------------------------------------------------------
-- 4. Helper functions
-- ---------------------------------------------------------------------------
create or replace function public.is_platform_admin()
returns boolean
language sql
security definer
stable
set search_path = public, auth
as $$
  select exists (
    select 1
    from public.platform_admins
    where user_id = auth.uid()
  );
$$;

revoke all on function public.is_platform_admin() from public, anon;
grant execute on function public.is_platform_admin() to authenticated;

-- Row policies that depend on the helper are created after it exists.
drop policy if exists "Landlords read their own account" on public.landlord_accounts;
create policy "Landlords read their own account"
  on public.landlord_accounts for select
  to authenticated
  using (auth.uid() = user_id or public.is_platform_admin());

drop policy if exists "Platform admins read the audit log" on public.platform_admin_audit_logs;
create policy "Platform admins read the audit log"
  on public.platform_admin_audit_logs for select
  to authenticated
  using (public.is_platform_admin());

-- Caller's own plan/status, defaulting safely when no account row exists yet.
create or replace function public.get_my_account_status()
returns table (
  plan text,
  status text,
  max_units integer,
  plan_expires_at date
)
language sql
security definer
stable
set search_path = public, auth
as $$
  select
    coalesce(la.plan, 'free')::text as plan,
    coalesce(la.status, 'active')::text as status,
    la.max_units,
    la.plan_expires_at
  from (select auth.uid() as caller_id) caller
  left join public.landlord_accounts la on la.user_id = caller.caller_id;
$$;

revoke all on function public.get_my_account_status() from public, anon;
grant execute on function public.get_my_account_status() to authenticated;

-- ---------------------------------------------------------------------------
-- 5. Overview KPIs
-- Aggregates only. Never returns tenant PII, password hashes or tokens.
-- Optional app tables are checked with to_regclass before being queried.
-- ---------------------------------------------------------------------------
create or replace function public.admin_get_platform_overview()
returns jsonb
language plpgsql
security definer
stable
set search_path = public, auth
as $$
declare
  v_overview jsonb := '{}'::jsonb;
  v_count bigint := 0;
  v_count_secondary bigint := 0;
  v_amount numeric := 0;
begin
  if not public.is_platform_admin() then
    raise exception 'Forbidden: admin access required';
  end if;

  select count(*) into v_count from auth.users;
  v_overview := v_overview || jsonb_build_object('total_landlords', v_count);

  select count(*) into v_count
  from auth.users
  where created_at >= now() - interval '7 days';
  v_overview := v_overview || jsonb_build_object('new_landlords_7d', v_count);

  select count(*) into v_count
  from auth.users
  where created_at >= now() - interval '30 days';
  v_overview := v_overview || jsonb_build_object('new_landlords_30d', v_count);

  select count(*) into v_count
  from auth.users
  where lower(coalesce(raw_app_meta_data->>'provider', 'email')) = 'google';
  v_overview := v_overview || jsonb_build_object('google_landlords', v_count);

  select count(*) into v_count
  from auth.users
  where lower(coalesce(raw_app_meta_data->>'provider', 'email')) <> 'google';
  v_overview := v_overview || jsonb_build_object('email_landlords', v_count);

  select count(*) into v_count
  from auth.users u
  left join public.landlord_accounts la on la.user_id = u.id
  where coalesce(la.status, 'active') = 'active';
  v_overview := v_overview || jsonb_build_object('active_accounts', v_count);

  select count(*) into v_count
  from auth.users u
  left join public.landlord_accounts la on la.user_id = u.id
  where la.status = 'trial';
  v_overview := v_overview || jsonb_build_object('trial_accounts', v_count);

  select count(*) into v_count
  from auth.users u
  left join public.landlord_accounts la on la.user_id = u.id
  where la.status = 'pending';
  v_overview := v_overview || jsonb_build_object('pending_accounts', v_count);

  select count(*) into v_count
  from auth.users u
  left join public.landlord_accounts la on la.user_id = u.id
  where la.status = 'suspended';
  v_overview := v_overview || jsonb_build_object('suspended_accounts', v_count);

  -- Properties and units.
  if to_regclass('public.properties') is not null then
    execute 'select count(*) from public.properties' into v_count;
  else
    v_count := 0;
  end if;
  v_overview := v_overview || jsonb_build_object('total_properties', v_count);

  if to_regclass('public.units') is not null then
    execute $query$
      select
        count(*) filter (where lower(coalesce(status, '')) = 'occupied'),
        count(*) filter (where lower(coalesce(status, '')) <> 'occupied')
      from public.units
    $query$ into v_count, v_count_secondary;
  else
    v_count := 0;
    v_count_secondary := 0;
  end if;
  v_overview := v_overview || jsonb_build_object(
    'total_units', v_count + v_count_secondary,
    'occupied_units', v_count,
    'vacant_units', v_count_secondary
  );

  -- Vacant units that already have room photos, when the photo table exists.
  if to_regclass('public.unit_photos') is not null
     and to_regclass('public.units') is not null then
    execute $query$
      select count(distinct up.unit_id)
      from public.unit_photos up
      join public.units u on u.id::text = up.unit_id::text
      where lower(coalesce(u.status, '')) = 'vacant'
    $query$ into v_count;
  else
    v_count := 0;
  end if;
  v_overview := v_overview || jsonb_build_object('vacant_listings_with_photos', v_count);

  -- Payments: lifetime count plus the current calendar month total.
  if to_regclass('public.payments') is not null then
    execute 'select count(*) from public.payments' into v_count;
    execute $query$
      select coalesce(sum(amount), 0)
      from public.payments
      where paid_at >= date_trunc('month', now())
        and paid_at < date_trunc('month', now()) + interval '1 month'
    $query$ into v_amount;
  else
    v_count := 0;
    v_amount := 0;
  end if;
  v_overview := v_overview || jsonb_build_object(
    'total_payments_count', v_count,
    'total_payments_amount', v_amount
  );

  -- Pending rental applications.
  if to_regclass('public.rental_applications') is not null then
    execute $query$
      select count(*)
      from public.rental_applications
      where lower(coalesce(status, '')) = 'pending'
    $query$ into v_count;
  else
    v_count := 0;
  end if;
  v_overview := v_overview || jsonb_build_object('pending_applications', v_count);

  -- Open repairs: repair_requests when present, otherwise the maintenance
  -- ticket queue used by this project.
  if to_regclass('public.repair_requests') is not null
     and exists (
       select 1
       from information_schema.columns
       where table_schema = 'public'
         and table_name = 'repair_requests'
         and column_name = 'status'
     ) then
    execute $query$
      select count(*)
      from public.repair_requests
      where lower(coalesce(status, '')) not in ('resolved', 'closed')
    $query$ into v_count;
  elsif to_regclass('public.maintenance_tickets') is not null then
    execute $query$
      select count(*)
      from public.maintenance_tickets
      where lower(coalesce(status, '')) not in ('resolved', 'closed')
    $query$ into v_count;
  else
    v_count := 0;
  end if;
  v_overview := v_overview || jsonb_build_object('open_repair_requests', v_count);

  -- Logged property expenses.
  if to_regclass('public.property_expenses') is not null then
    execute 'select count(*) from public.property_expenses' into v_count;
  else
    v_count := 0;
  end if;
  v_overview := v_overview || jsonb_build_object('expenses_count', v_count);

  return v_overview;
end;
$$;

revoke all on function public.admin_get_platform_overview() from public, anon;
grant execute on function public.admin_get_platform_overview() to authenticated;

-- ---------------------------------------------------------------------------
-- 6. Landlord directory
-- Joins auth.users with safe identity fields only, plus per-landlord counts.
-- No password hashes, refresh tokens or tenant PII are ever selected.
-- ---------------------------------------------------------------------------
create or replace function public.admin_list_landlords(
  p_search text default '',
  p_status text default 'all',
  p_plan text default 'all'
)
returns table (
  user_id uuid,
  email text,
  full_name text,
  provider text,
  created_at timestamptz,
  last_sign_in_at timestamptz,
  email_confirmed_at timestamptz,
  plan text,
  status text,
  max_units integer,
  plan_expires_at date,
  owner_phone text,
  admin_notes text,
  property_count bigint,
  unit_count bigint,
  occupied_count bigint,
  vacant_count bigint,
  payment_count bigint,
  last_payment_at timestamptz
)
language plpgsql
security definer
stable
set search_path = public, auth
as $$
declare
  v_stats_ctes text := '';
  v_sql text;
begin
  if not public.is_platform_admin() then
    raise exception 'Forbidden: admin access required';
  end if;

  if to_regclass('public.properties') is not null then
    v_stats_ctes := v_stats_ctes || $cte$
      property_stats as (
        select user_id::text as user_id, count(*)::bigint as property_count
        from public.properties
        group by user_id::text
      ),
    $cte$;
  else
    v_stats_ctes := v_stats_ctes || $cte$
      property_stats as (
        select null::text as user_id, 0::bigint as property_count
        where false
      ),
    $cte$;
  end if;

  if to_regclass('public.units') is not null then
    v_stats_ctes := v_stats_ctes || $cte$
      unit_stats as (
        select
          user_id::text as user_id,
          count(*) as unit_count,
          count(*) filter (where lower(coalesce(status, '')) = 'occupied') as occupied_count,
          count(*) filter (where lower(coalesce(status, '')) <> 'occupied') as vacant_count
        from public.units
        group by user_id::text
      ),
    $cte$;
  else
    v_stats_ctes := v_stats_ctes || $cte$
      unit_stats as (
        select null::text as user_id, 0::bigint as unit_count,
               0::bigint as occupied_count, 0::bigint as vacant_count
        where false
      ),
    $cte$;
  end if;

  if to_regclass('public.payments') is not null then
    v_stats_ctes := v_stats_ctes || $cte$
      payment_stats as (
        select
          user_id::text as user_id,
          count(*)::bigint as payment_count,
          max(paid_at) as last_payment_at
        from public.payments
        group by user_id::text
      ),
    $cte$;
  else
    v_stats_ctes := v_stats_ctes || $cte$
      payment_stats as (
        select null::text as user_id, 0::bigint as payment_count,
               null::timestamptz as last_payment_at
        where false
      ),
    $cte$;
  end if;

  v_sql := 'with ' || v_stats_ctes || $query$
    base as (
      select
        u.id as user_id,
        u.email::text as email,
        coalesce(
          nullif(btrim(u.raw_user_meta_data->>'full_name'), ''),
          nullif(btrim(u.raw_user_meta_data->>'name'), ''),
          split_part(coalesce(u.email, ''), '@', 1)
        )::text as full_name,
        coalesce(nullif(u.raw_app_meta_data->>'provider', ''), 'email')::text as provider,
        u.created_at,
        u.last_sign_in_at,
        u.email_confirmed_at,
        coalesce(la.plan, 'free')::text as plan,
        coalesce(la.status, 'active')::text as status,
        la.max_units,
        la.plan_expires_at,
        coalesce(la.owner_phone, '')::text as owner_phone,
        coalesce(la.admin_notes, '')::text as admin_notes
      from auth.users u
      left join public.landlord_accounts la on la.user_id = u.id
    )
    select
      b.user_id,
      b.email,
      b.full_name,
      b.provider,
      b.created_at,
      b.last_sign_in_at,
      b.email_confirmed_at,
      b.plan,
      b.status,
      b.max_units,
      b.plan_expires_at,
      b.owner_phone,
      b.admin_notes,
      coalesce(ps.property_count, 0)::bigint as property_count,
      coalesce(us.unit_count, 0)::bigint as unit_count,
      coalesce(us.occupied_count, 0)::bigint as occupied_count,
      coalesce(us.vacant_count, 0)::bigint as vacant_count,
      coalesce(pay.payment_count, 0)::bigint as payment_count,
      pay.last_payment_at
    from base b
    left join property_stats ps on ps.user_id = b.user_id::text
    left join unit_stats us on us.user_id = b.user_id::text
    left join payment_stats pay on pay.user_id = b.user_id::text
    where
      (
        btrim(coalesce($1::text, '')) = ''
        or b.full_name ilike '%' || btrim($1::text) || '%'
        or coalesce(b.email, '') ilike '%' || btrim($1::text) || '%'
        or b.owner_phone ilike '%' || btrim($1::text) || '%'
      )
      and (coalesce($2::text, 'all') = 'all' or b.status = $2::text)
      and (coalesce($3::text, 'all') = 'all' or b.plan = $3::text)
    order by b.created_at desc
  $query$;

  return query execute v_sql using p_search, p_status, p_plan;
end;
$$;

revoke all on function public.admin_list_landlords(text, text, text) from public, anon;
grant execute on function public.admin_list_landlords(text, text, text) to authenticated;

-- ---------------------------------------------------------------------------
-- 7. Update one landlord account (plan, status, cap, expiry, notes)
-- ---------------------------------------------------------------------------
create or replace function public.admin_update_landlord_account(
  p_target_user_id uuid,
  p_plan text,
  p_status text,
  p_max_units integer,
  p_plan_expires_at date,
  p_owner_phone text,
  p_admin_notes text
)
returns table (
  user_id uuid,
  plan text,
  status text,
  max_units integer,
  plan_expires_at date,
  owner_phone text,
  admin_notes text,
  updated_by uuid,
  created_at timestamptz,
  updated_at timestamptz
)
language plpgsql
security definer
set search_path = public, auth
as $$
#variable_conflict use_column
declare
  v_plan text := lower(btrim(coalesce(p_plan, 'free')));
  v_status text := lower(btrim(coalesce(p_status, 'active')));
  v_before public.landlord_accounts%rowtype;
  v_after public.landlord_accounts%rowtype;
  v_had_before boolean := false;
begin
  if not public.is_platform_admin() then
    raise exception 'Forbidden: admin access required';
  end if;

  if p_target_user_id is null then
    raise exception 'Choose a landlord account to update.';
  end if;

  if v_plan not in ('free', 'starter', 'growth', 'custom') then
    raise exception 'Invalid plan. Use free, starter, growth or custom.';
  end if;

  if v_status not in ('active', 'trial', 'pending', 'suspended') then
    raise exception 'Invalid status. Use active, trial, pending or suspended.';
  end if;

  if p_max_units is not null and p_max_units < 0 then
    raise exception 'Max units cannot be negative. Leave it blank for unlimited.';
  end if;

  if p_target_user_id = auth.uid() and v_status = 'suspended' then
    raise exception 'You cannot suspend your own admin account.';
  end if;

  select * into v_before
  from public.landlord_accounts
  where landlord_accounts.user_id = p_target_user_id;
  v_had_before := found;

  insert into public.landlord_accounts (
    user_id,
    plan,
    status,
    max_units,
    plan_expires_at,
    owner_phone,
    admin_notes,
    updated_by,
    created_at,
    updated_at
  )
  values (
    p_target_user_id,
    v_plan,
    v_status,
    p_max_units,
    p_plan_expires_at,
    nullif(btrim(coalesce(p_owner_phone, '')), ''),
    nullif(btrim(coalesce(p_admin_notes, '')), ''),
    auth.uid(),
    now(),
    now()
  )
  on conflict (user_id) do update
  set plan = excluded.plan,
      status = excluded.status,
      max_units = excluded.max_units,
      plan_expires_at = excluded.plan_expires_at,
      owner_phone = excluded.owner_phone,
      admin_notes = excluded.admin_notes,
      updated_by = excluded.updated_by,
      updated_at = now()
  returning * into v_after;

  insert into public.platform_admin_audit_logs (
    actor_user_id,
    target_user_id,
    action,
    details
  )
  values (
    auth.uid(),
    p_target_user_id,
    'update_landlord_account',
    jsonb_build_object(
      'before',
      case
        when not v_had_before then null
        else jsonb_build_object(
          'plan', v_before.plan,
          'status', v_before.status,
          'max_units', v_before.max_units,
          'plan_expires_at', v_before.plan_expires_at,
          'owner_phone', v_before.owner_phone,
          'admin_notes', v_before.admin_notes
        )
      end,
      'after',
      jsonb_build_object(
        'plan', v_after.plan,
        'status', v_after.status,
        'max_units', v_after.max_units,
        'plan_expires_at', v_after.plan_expires_at,
        'owner_phone', v_after.owner_phone,
        'admin_notes', v_after.admin_notes
      )
    )
  );

  return query
  select
    v_after.user_id,
    v_after.plan,
    v_after.status,
    v_after.max_units,
    v_after.plan_expires_at,
    v_after.owner_phone,
    v_after.admin_notes,
    v_after.updated_by,
    v_after.created_at,
    v_after.updated_at;
end;
$$;

revoke all on function public.admin_update_landlord_account(
  uuid, text, text, integer, date, text, text
) from public, anon;
grant execute on function public.admin_update_landlord_account(
  uuid, text, text, integer, date, text, text
) to authenticated;

-- ---------------------------------------------------------------------------
-- 8. Recent admin actions
-- ---------------------------------------------------------------------------
create or replace function public.admin_list_audit_logs(p_limit integer default 50)
returns table (
  id uuid,
  actor_email text,
  target_email text,
  action text,
  details jsonb,
  created_at timestamptz
)
language plpgsql
security definer
stable
set search_path = public, auth
as $$
declare
  v_limit integer := least(200, greatest(1, coalesce(p_limit, 50)));
begin
  if not public.is_platform_admin() then
    raise exception 'Forbidden: admin access required';
  end if;

  return query
  select
    l.id,
    actor.email::text as actor_email,
    target.email::text as target_email,
    l.action::text as action,
    l.details,
    l.created_at
  from public.platform_admin_audit_logs l
  left join auth.users actor on actor.id = l.actor_user_id
  left join auth.users target on target.id = l.target_user_id
  order by l.created_at desc
  limit v_limit;
end;
$$;

revoke all on function public.admin_list_audit_logs(integer) from public, anon;
grant execute on function public.admin_list_audit_logs(integer) to authenticated;

notify pgrst, 'reload schema';

-- ---------------------------------------------------------------------------
-- ONE-TIME BOOTSTRAP (run manually, once)
-- The allowlist has no client write policies, so the first admin is added from
-- the Supabase SQL Editor. Replace with your exact KodiFlow login email, then
-- run once in Supabase SQL Editor:
--
-- INSERT INTO public.platform_admins (user_id, note)
-- SELECT id, 'Primary Platform Admin'
-- FROM auth.users
-- WHERE lower(email) = lower('YOUR_ADMIN_EMAIL_HERE')
-- ON CONFLICT (user_id) DO NOTHING;
-- ---------------------------------------------------------------------------
