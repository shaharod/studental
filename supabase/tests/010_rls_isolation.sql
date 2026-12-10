-- Security: who can read what.
-- Runs in a transaction that is rolled back, so test data never persists.
begin;
select plan(10);

-- Two separate students, each with their own solo workspace.
select tests.create_user('alice@test.local') as alice \gset
select tests.create_user('bob@test.local') as bob \gset

-- 1. RLS is switched on for every table in public and private (catches a forgotten one).
select is(
  (select count(*) from pg_tables
   where schemaname in ('public', 'private') and not rowsecurity),
  0::bigint,
  'row-level security is enabled on every table'
);

-- 2. The signup trigger set Alice up.
select is(
  (select count(*) from public.workspace_members where user_id = :'alice' and status = 'active'),
  1::bigint,
  'a new user gets exactly one active solo workspace'
);

-- 3. Anonymous visitor: sees nothing in any table.
select tests.act_as_anon();
select is(
  (select count(*) from tests.public_tables() t where tests.visible_rows(t) > 0),
  0::bigint,
  'anonymous visitor reads nothing from any table'
);
select tests.reset_role();

-- 4. When 2FA is REQUIRED, a password-only session (aal1) sees nothing.
update private.app_settings set value = 'true' where key = 'auth.requireMfa';
select tests.act_as(:'alice', 'aal1');
select is(
  (select count(*) from tests.public_tables() t where tests.visible_rows(t) > 0),
  0::bigint,
  'with 2FA required, a session without 2FA reads nothing'
);
select tests.reset_role();

-- 4b. When 2FA is NOT required, a password session sees its own workspace.
update private.app_settings set value = 'false' where key = 'auth.requireMfa';
select tests.act_as(:'alice', 'aal1');
select is((select count(*) from public.workspaces), 1::bigint,
          'with 2FA off, a password session sees its own workspace');
select tests.reset_role();

-- 5-7. Alice with 2FA: sees her own workspace and nothing of Bob's.
select tests.act_as(:'alice');
select is((select count(*) from public.workspaces), 1::bigint, 'Alice sees only her own workspace');
select is(
  (select count(*) from public.workspace_members where user_id = :'bob'),
  0::bigint,
  'Alice cannot see Bob''s membership'
);
select is(
  (select count(*) from public.profiles where user_id = :'bob'),
  0::bigint,
  'Alice cannot see Bob''s profile (not in her workspace)'
);

-- 8. Alice can't add herself to Bob's workspace directly.
select throws_ok(
  format($$insert into public.workspace_members (workspace_id, user_id, status)
           select id, %L, 'active' from public.workspaces limit 1$$, :'alice'),
  '42501', null,
  'members cannot be inserted directly by a client'
);

-- 9. The audit log is invisible to clients.
select is(tests.visible_rows('public.audit_log'), -1::bigint, 'clients have no access to the audit log');
select tests.reset_role();

select * from finish();
rollback;
