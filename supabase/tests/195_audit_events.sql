-- Migration 29 (L4): account events in the audit log, "new device" for logins, and the
-- controlled removal of old rows (the only delete the append-only log allows).
begin;
select plan(17);

select (value #>> '{}')::int as keep_months from private.app_settings where key = 'audit.keepMonths' \gset

select tests.create_user('meredith@test.local') as mer \gset
select tests.create_user('derek@test.local') as der \gset

-- 1-2. Only the server (service role) may record account events.
select tests.act_as(:'mer');
select throws_ok($$select public.audit_auth_event('login', auth.uid(), '{}')$$, '42501', null,
                 'a logged-in user cannot write account events');
select tests.act_as_anon();
select throws_ok($$select public.audit_auth_event('login_failed', null, '{}')$$, '42501', null,
                 'a visitor cannot write account events');
select tests.reset_role();

-- 3. Only known events.
set local role service_role;
select throws_ok($$select public.audit_auth_event('make_admin', null, '{}')$$, '22023', null,
                 'an unknown event is refused');

-- 4. The very first login ever is not a "new device" (no email right after sign-up).
select is(public.audit_auth_event('login', :'mer', '{"device": "d1", "step": "password"}') ->> 'new_device',
          'false', 'first login ever: not a new device');

-- 5. A later login from another browser is a new device.
select is(public.audit_auth_event('login', :'mer', '{"device": "d2"}') ->> 'new_device',
          'true', 'a browser never used before: new device');

-- 6. The same browser again is not.
select is(public.audit_auth_event('login', :'mer', '{"device": "d1"}') ->> 'new_device',
          'false', 'a known browser: not a new device');

-- 7. The browser used at sign-up counts as known; a first login from elsewhere is still "first".
select public.audit_auth_event('sign_up', :'der', '{"device": "s1"}');
select is(public.audit_auth_event('login', :'der', '{"device": "s2"}') ->> 'new_device',
          'false', 'first login after sign-up (another browser): not a new device');
select is(public.audit_auth_event('login', :'der', '{"device": "s1"}') ->> 'new_device',
          'false', 'the sign-up browser is known');

-- 8. Events without a device say nothing about it; failed logins have no user.
select is(public.audit_auth_event('login_failed', null, '{"email_hash": "x"}') ->> 'new_device',
          null, 'no device: new_device is null');
reset role;

-- 9. The rows are there, written as the named person, entity "account".
select is((select count(*)::int from public.audit_log
           where actor_user_id = :'mer'::uuid and action = 'login' and entity = 'account'
             and entity_id = :'mer'),
          3, 'login rows are written for the named person');

-- 10. Still append-only: no update.
select throws_ok('update public.audit_log set action = ''tampered''', '42501', null,
                 'audit rows still cannot be updated');

-- Old rows (older than audit.keepMonths), written directly by the superuser for the test.
insert into public.audit_log (occurred_at, actor_user_id, action, entity, entity_id)
values (now() - make_interval(months => :keep_months, days => 1), :'mer', 'login', 'account', 'old');
insert into private.auth_attempts (occurred_at, email_hash, ip, kind, success)
values (now() - make_interval(months => :keep_months, days => 1), 'oldhash', '1.1.1.1', 'password', false);

-- 11. An old row can't be deleted outside the purge either.
select throws_ok($$delete from public.audit_log where entity_id = 'old'$$, '42501', null,
                 'old rows cannot be deleted outside the purge');

-- 12. With the purge flag set by hand, a FRESH row still can't be deleted.
select set_config('studental.audit_purge', 'on', true);
select throws_ok($$delete from public.audit_log where actor_user_id = '$$ || :'mer' || $$' and entity_id <> 'old'$$,
                 '42501', null, 'fresh rows cannot be deleted even with the purge flag');
select set_config('studental.audit_purge', 'off', true);

-- 13. The purge removes old audit rows and old login attempts, and keeps fresh rows.
select is(private.purge_audit(true), 1, 'the purge removes the old audit row');
select ok(not exists (select 1 from private.auth_attempts where email_hash = 'oldhash')
          and (select count(*) from public.audit_log where actor_user_id = :'mer'::uuid) = 3,
          'old login attempts go too; fresh rows stay');

-- 14. The purge leaves a note of what it removed.
select is((select metadata from public.audit_log where action = 'purge' order by id desc limit 1),
          '{"audit_rows": 1, "login_attempts": 1}'::jsonb, 'the purge writes what it removed');

-- 15. Without force it runs at most once every audit.purgeEveryHours.
insert into public.audit_log (occurred_at, action, entity)
values (now() - make_interval(months => :keep_months, days => 1), 'login', 'account');
select is(private.purge_audit(), 0, 'a second purge soon after does nothing');

select * from finish();
rollback;
