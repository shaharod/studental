-- Test helpers, loaded before the other test files (alphabetical order).
-- They live in a "tests" schema that only exists in the local test database.
-- Not a real migration: never deployed.
begin;
create extension if not exists pgtap with schema extensions;

create schema if not exists tests;
grant usage on schema tests to anon, authenticated;

-- Create a confirmed user; the signup trigger gives them a profile + solo workspace.
create or replace function tests.create_user(p_email text) returns uuid
language plpgsql security definer set search_path = ''
as $$
declare v_id uuid := gen_random_uuid();
begin
  insert into auth.users (id, instance_id, aud, role, email, encrypted_password,
                          email_confirmed_at, raw_user_meta_data, created_at, updated_at)
  values (v_id, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated',
          p_email, '', now(), jsonb_build_object('display_name', split_part(p_email, '@', 1)), now(), now());
  return v_id;
end $$;

-- Make two users partners (migration 16: a partner is a link; each keeps their own calendar).
create or replace function tests.pair(p_one uuid, p_two uuid) returns void
language sql security definer set search_path = ''
as $$
  insert into public.partner_links (user_a, user_b)
  values (least(p_one, p_two), greatest(p_one, p_two)) on conflict do nothing
$$;

-- Act as a logged-in user. p_full = fully logged in (claim sd_ok: code, trusted browser, approved
-- passkey or email link; migration 32); false = a half login (right password, no code yet).
drop function if exists tests.act_as(uuid, text);  -- the old 2FA-era helper (local test DB only)
create or replace function tests.act_as(p_user_id uuid, p_full boolean default true) returns void
language plpgsql as $$
begin
  perform set_config('request.jwt.claims',
    jsonb_build_object('sub', p_user_id, 'role', 'authenticated', 'aal', 'aal1', 'sd_ok', p_full)::text, true);
  execute 'set local role authenticated';
end $$;

-- Act as a logged-out visitor.
create or replace function tests.act_as_anon() returns void
language plpgsql as $$
begin
  perform set_config('request.jwt.claims', jsonb_build_object('role', 'anon')::text, true);
  execute 'set local role anon';
end $$;

-- Back to the superuser.
create or replace function tests.reset_role() returns void
language plpgsql as $$
begin
  perform set_config('request.jwt.claims', '', true);
  execute 'reset role';
end $$;

-- Every table in the public schema, so new tables are checked automatically.
create or replace function tests.public_tables() returns setof text
language sql stable as $$
  select format('%I.%I', schemaname, tablename) from pg_tables
  where schemaname = 'public' order by tablename
$$;

-- Number of rows the CURRENT role can see in a table; -1 if access is denied outright.
create or replace function tests.visible_rows(p_table text) returns bigint
language plpgsql as $$
declare n bigint;
begin
  execute format('select count(*) from %s', p_table) into n;
  return n;
exception when insufficient_privilege then
  return -1;
end $$;

grant execute on all functions in schema tests to anon, authenticated;

select plan(1);
select pass('helpers loaded');
select * from finish();
commit;
