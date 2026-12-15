-- Rules enforced by the database itself: one person per calendar (migration 16) and the
-- append-only audit log.
begin;
select plan(5);

select tests.create_user('owner@test.local') as owner \gset
select tests.create_user('extra@test.local') as extra \gset
select workspace_id as ws from public.workspace_members where user_id = :'owner' \gset
delete from public.workspace_members where user_id = :'extra';

-- 1. A calendar belongs to one person: a second active member is rejected.
select throws_ok(
  format($$insert into public.workspace_members (workspace_id, user_id, status) values (%L, %L, 'active')$$,
         :'ws', :'extra'),
  '23514', null,
  'a second active member is rejected'
);

-- 2. A pending member is not active, so it is not refused.
select lives_ok(
  format($$insert into public.workspace_members (workspace_id, user_id, status) values (%L, %L, 'pending')$$,
         :'ws', :'extra'),
  'a pending member is not counted'
);

-- 3. The last active member cannot be removed.
select throws_ok(
  format($$update public.workspace_members set status = 'removed' where user_id = %L$$, :'owner'),
  '23514', null,
  'the last active member cannot be removed'
);

-- 4-5. Audit log: rows can be written, never changed or deleted (even by the superuser).
select private.write_audit('create', 'workspace', :'ws', :'ws'::uuid);
select throws_ok('update public.audit_log set action = ''tampered''', '42501', null,
                 'audit log rows cannot be updated');
select throws_ok('delete from public.audit_log', '42501', null,
                 'audit log rows cannot be deleted');

select * from finish();
rollback;
