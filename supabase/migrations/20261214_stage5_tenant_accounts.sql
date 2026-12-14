-- Stage 5: self-service tenant phone accounts.
-- Tenants create a 4+ character PIN/password once, then sign in with the phone
-- number registered on their tenancy. Secrets are stored as bcrypt hashes and
-- are only touched by the security-definer RPCs below.
-- Safe to run more than once.

create extension if not exists pgcrypto;

-- ---------------------------------------------------------------------------
-- Canonical phone match key: 2547XXXXXXXX / 2541XXXXXXXX
-- ---------------------------------------------------------------------------
create or replace function public.normalize_kenyan_phone(p_phone text)
returns text
language sql
immutable
set search_path = public
as $$
  select case
    when digits = '' then null
    when length(digits) = 12 and digits like '254%' then digits
    when length(digits) = 10 and digits like '0%' then '254' || substr(digits, 2)
    when length(digits) = 9 then '254' || digits
    else digits
  end
  from (
    select regexp_replace(coalesce(p_phone, ''), '[^0-9]', '', 'g') as digits
  ) normalized;
$$;

-- ---------------------------------------------------------------------------
-- Tenant accounts (one row per normalized phone number)
-- ---------------------------------------------------------------------------
create table if not exists public.tenant_accounts (
  phone text primary key,
  secret_hash text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.tenant_accounts enable row level security;

-- Landlords reset an account from the unit edit modal when a tenant forgets
-- their PIN. Only phones registered on one of their own units can be deleted.
drop policy if exists "Owners reset tenant accounts" on public.tenant_accounts;
create policy "Owners reset tenant accounts"
  on public.tenant_accounts for delete
  to authenticated
  using (
    exists (
      select 1
      from public.units u
      join public.properties p on p.id = u.property_id
      where p.user_id = auth.uid()
        and (
          public.normalize_kenyan_phone(u.tenant_phone) = tenant_accounts.phone
          or exists (
            select 1
            from jsonb_array_elements_text(
              coalesce(u.secondary_phones, '[]'::jsonb)
            ) as secondary(value)
            where public.normalize_kenyan_phone(secondary.value) = tenant_accounts.phone
          )
        )
    )
  );

revoke all on public.tenant_accounts from anon;
grant delete on public.tenant_accounts to authenticated;

-- ---------------------------------------------------------------------------
-- Create account: tenant picks a 4+ character PIN/password
-- ---------------------------------------------------------------------------
create or replace function public.register_tenant_account(
  p_phone text,
  p_secret text
)
returns jsonb
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_phone text := public.normalize_kenyan_phone(p_phone);
  v_secret text := coalesce(p_secret, '');
  v_match integer;
begin
  if v_phone is null or v_phone !~ '^254[17][0-9]{8}$' then
    raise exception 'Enter a valid Kenyan phone number: 07…, 01…, or +254…';
  end if;

  if length(v_secret) < 4 then
    raise exception 'Choose a PIN or password with at least 4 characters.';
  end if;

  select count(*) into v_match
  from public.units u
  where (
    public.normalize_kenyan_phone(u.tenant_phone) = v_phone
    or exists (
      select 1
      from jsonb_array_elements_text(
        coalesce(u.secondary_phones, '[]'::jsonb)
      ) as secondary(value)
      where public.normalize_kenyan_phone(secondary.value) = v_phone
    )
  );

  if v_match = 0 then
    raise exception 'This phone number is not registered on any unit yet. Ask your landlord or caretaker to add it to your tenancy first.';
  end if;

  if exists (select 1 from public.tenant_accounts where phone = v_phone) then
    raise exception 'A tenant account already exists for this phone number. Sign in instead, or ask your landlord to reset it.';
  end if;

  insert into public.tenant_accounts (phone, secret_hash)
  values (v_phone, crypt(v_secret, gen_salt('bf')));

  return jsonb_build_object('phone', v_phone, 'signedInAt', now());
end;
$$;

-- ---------------------------------------------------------------------------
-- Sign in: phone number + PIN/password
-- ---------------------------------------------------------------------------
create or replace function public.login_tenant_account(
  p_phone text,
  p_secret text
)
returns jsonb
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_phone text := public.normalize_kenyan_phone(p_phone);
  v_hash text;
begin
  if v_phone is null or v_phone !~ '^254[17][0-9]{8}$' then
    raise exception 'Enter a valid Kenyan phone number: 07…, 01…, or +254…';
  end if;

  select secret_hash into v_hash
  from public.tenant_accounts
  where phone = v_phone;

  if v_hash is null then
    raise exception 'No tenant account found for this phone number. Create an account first.';
  end if;

  if crypt(coalesce(p_secret, ''), v_hash) <> v_hash then
    raise exception 'Incorrect PIN or password. Try again, or ask your landlord to reset your account.';
  end if;

  return jsonb_build_object('phone', v_phone, 'signedInAt', now());
end;
$$;

revoke all on function public.register_tenant_account(text, text) from public;
revoke all on function public.login_tenant_account(text, text) from public;
grant execute on function public.register_tenant_account(text, text) to anon, authenticated;
grant execute on function public.login_tenant_account(text, text) to anon, authenticated;
