-- Rules enforced by the database itself: member limit and append-only audit log.
-- The limit is read from app_settings, never hard-coded here.
begin;
select plan(6);

select tests.create_user('owner@test.local') as owner \gset
select workspace_id as ws from public.workspace_members where user_id = :'owner' \gset
select private.setting_int('members.max') as max_members \gset

-- Create (max + 1) extra users. Each gets their own solo workspace; to join ours they
-- first leave theirs (removed), which needs their solo workspace to keep a member,
-- so instead we delete their solo membership as the superuser.
create temp table extra_users as
  select tests.create_user('extra' || i || '@test.local') as id
  from generate_series(1, :max_members + 1) i;
delete from public.workspace_members where user_id in (select id from extra_users);

-- 1. Fill the workspace up to the maximum: allowed.
select lives_ok(
  format($$insert into public.workspace_members (workspace_id, user_id, status)
           select %L, id, 'active' from extra_users limit %s$$, :'ws', :max_members - 1),
  'members can be added up to members.max'
);

-- 2. One more active member: rejected by the database.
select throws_ok(
  format($$insert into public.workspace_members (workspace_id, user_id, status)
           select %L, id, 'active' from extra_users
           where id not in (select user_id from public.workspace_members) limit 1$$, :'ws'),
  '23514', null,
  'adding a member beyond members.max is rejected'
);

-- 3. A pending (not yet approved) member does not count toward the limit.
select lives_ok(
  format($$insert into public.workspace_members (workspace_id, user_id, status)
           select %L, id, 'pending' from extra_users
           where id not in (select user_id from public.workspace_members) limit 1$$, :'ws'),
  'a pending member can be added even when full'
);

-- 4. The last active member cannot be removed.
select tests.create_user('solo@test.local') as solo \gset
select throws_ok(
  format($$update public.workspace_members set status = 'removed' where user_id = %L$$, :'solo'),
  '23514', null,
  'the last active member cannot be removed'
);

-- 5-6. Audit log: rows can be written, never changed or deleted (even by the superuser).
select private.write_audit('create', 'workspace', :'ws', :'ws'::uuid);
select throws_ok('update public.audit_log set action = ''tampered''', '42501', null,
                 'audit log rows cannot be updated');
select throws_ok('delete from public.audit_log', '42501', null,
                 'audit log rows cannot be deleted');

select * from finish();
rollback;
