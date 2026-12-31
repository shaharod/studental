-- Device seals, Start Over and the second-device banner (Revision 4 step 3, migration 33).
-- The database only stores and shape-checks the seals; the browsers check them (unit tests in device-crypto.test.ts).
begin;
select plan(57);
update private.app_settings set value = 'true' where key = 'patients.namesOn'; -- names are saved here, whatever the switch says

select repeat('A', 87) as pub_a, repeat('B', 87) as pub_b, repeat('C', 87) as pub_c, repeat('D', 87) as pub_d \gset
select 'w1.' || repeat('E', 87) || '.iv.sealed1' as w1, 'w1.' || repeat('E', 87) || '.iv.sealed2' as w2,
       'w1.' || repeat('E', 87) || '.iv.sealed3' as w3,
       repeat('P', 43) as proof, repeat('R', 43) as proof2, repeat('S', 43) as proof3, repeat('Q', 43) as bad,
       's1.' || repeat('I', 16) || '.boxA' as box_a, 's1.' || repeat('I', 16) || '.boxB' as box_b,
       's1.' || repeat('I', 16) || '.boxC' as box_c,
       repeat('T', 43) as tag_a, repeat('U', 43) as tag_b, repeat('V', 43) as tag_c \gset
select gen_random_uuid() as sess_a, gen_random_uuid() as sess_b, gen_random_uuid() as sess_c \gset

create function tests.act_in_session(p_user uuid, p_session uuid) returns void
language plpgsql as $$
begin
  perform set_config('request.jwt.claims',
    jsonb_build_object('sub', p_user, 'role', 'authenticated', 'aal', 'aal1', 'sd_ok', true, 'session_id', p_session)::text, true);
  execute 'set local role authenticated';
end $$;

select tests.create_user('meredith@test.local') as mer \gset
select tests.create_user('derek@test.local') as der \gset

-- -----------------------------------------------------------------------------
-- 1. Seals are stored and shape-checked
-- -----------------------------------------------------------------------------
select tests.act_in_session(:'mer', :'sess_a');
select throws_ok(format('select public.register_first_device(%L, %L, %L, %L, %L, %L)', :'pub_a', 'Mac', :'w1', :'proof', 'junk', :'tag_a'),
  '22023', null, 'a bad secret box is refused');
select throws_ok(format('select public.register_first_device(%L, %L, %L, %L, %L, %L)', :'pub_a', 'Mac', :'w1', :'proof', :'box_a', 'short'),
  '22023', null, 'a bad tag is refused');
select throws_ok(format('select public.register_first_device(%L, %L, %L, %L, %L, %L)', :'pub_a', 'Mac', :'w1', :'proof', :'box_a', null),
  '22023', null, 'a box without a tag is refused');
select public.register_first_device(:'pub_a', 'Mac', :'w1', :'proof', :'box_a', :'tag_a') as dev_a \gset
select is((select session_ids from public.user_devices where id = :'dev_a'), array[:'sess_a'::uuid], 'the first device''s session is remembered');
select is((select secret_box || ' ' || wrapped_tag from public.this_device(:'pub_a')), :'box_a' || ' ' || :'tag_a',
  'this_device returns my seals');
select is((select count(*) from public.my_device_keys()), 1::bigint, 'my_device_keys lists my device');
select is((select wrapped_key from public.my_device_keys()), :'w1', 'with its wrapped key (to tag it)');
select is((select kind || ':' || key_version from public.this_device(:'pub_b')), 'unknown:1',
  'an unknown device learns the key version (for Start Over)');

-- Asking with a code seal; the approver reads it back.
select throws_ok(format('select public.request_device_approval(%L, %L, %L)', :'pub_b', 'iPhone', 'short'),
  '22023', null, 'a bad code seal is refused');
select request_id as req_b from public.request_device_approval(:'pub_b', 'iPhone', :'tag_b') \gset
select is((select code_seal from public.my_device_requests()), :'tag_b', 'the approver gets the code seal');
select public.approve_device(:'req_b', :'pub_b', :'w1', 1, :'proof', :'box_b', :'tag_b');
select is((select secret_box || ' ' || wrapped_tag from public.this_device(:'pub_b')), :'box_b' || ' ' || :'tag_b',
  'approving stores the new device''s seals');
select id as dev_b from public.my_device_keys() where public_key = :'pub_b' \gset

-- The new device swaps in its own long secret.
select throws_ok(format('select public.finish_device_setup(%L, 1, %L, %L, %L)', :'pub_b', :'box_c', :'tag_c', :'bad'),
  '42501', 'wrong key proof', 'finishing setup needs the key proof');
select throws_ok(format('select public.finish_device_setup(%L, 2, %L, %L, %L)', :'pub_b', :'box_c', :'tag_c', :'proof'),
  '55000', 'key changed', 'finishing setup with another key version is refused');
select lives_ok(format('select public.finish_device_setup(%L, 1, %L, %L, %L)', :'pub_b', :'box_c', :'tag_c', :'proof'),
  'finishing setup works');
select is((select wrapped_tag from public.this_device(:'pub_b')), :'tag_c', 'with the new seals');
select tests.reset_role();

-- -----------------------------------------------------------------------------
-- 3. A key change drops unknown devices in the same step
-- -----------------------------------------------------------------------------
-- A row the database made up (no seals): the browser finds its box doesn't open and reports it as unknown.
insert into public.user_devices (user_id, public_key, name, wrapped_key, key_version, session_id)
values (:'mer', :'pub_c', 'Fake', :'w1', 1, :'sess_c') returning id as dev_c \gset

select tests.act_in_session(:'mer', :'sess_a');
select throws_ok(format('select public.remove_device_and_rotate(null, 2, %L::jsonb, %L::jsonb, %L, %L, %L::jsonb)',
  jsonb_build_array(jsonb_build_object('deviceId', :'dev_a', 'wrapped', :'w2', 'box', :'box_a', 'tag', :'tag_a'),
                    jsonb_build_object('deviceId', :'dev_b', 'wrapped', :'w2', 'box', :'box_b', 'tag', :'tag_b')),
  '[]', :'proof', :'proof2', '[]'), '22023', null, 'a key change must remove something');
select throws_ok(format('select public.remove_device_and_rotate(null, 2, %L::jsonb, %L::jsonb, %L, %L, %L::jsonb)',
  jsonb_build_array(jsonb_build_object('deviceId', :'dev_a', 'wrapped', :'w2', 'box', :'box_a', 'tag', :'tag_a')),
  '[]', :'proof', :'proof2', jsonb_build_array(:'dev_c')), '55000', null,
  'the new key must still cover every remaining device');
select lives_ok(format('select public.remove_device_and_rotate(null, 2, %L::jsonb, %L::jsonb, %L, %L, %L::jsonb)',
  jsonb_build_array(jsonb_build_object('deviceId', :'dev_a', 'wrapped', :'w2', 'box', :'box_a', 'tag', :'tag_a'),
                    jsonb_build_object('deviceId', :'dev_b', 'wrapped', :'w2', 'box', :'box_b', 'tag', :'tag_b')),
  '[]', :'proof', :'proof2', jsonb_build_array(:'dev_c')), 'only the unknown device goes, with a key change');
select is((select kind from public.this_device(:'pub_c')), 'removed', 'the unknown device is removed');
select is((select key_version || ' ' || wrapped_tag from public.this_device(:'pub_b')), '2 ' || :'tag_b',
  'the others have the new key and new seals');
select tests.reset_role();
select ok(exists (select 1 from private.revoked_sessions where session_id = :'sess_c'), 'its session is logged out');
select ok(exists (select 1 from public.audit_log where action = 'device_remove' and entity_id = :'dev_c'::text
                  and (metadata ->> 'unknown')::boolean), 'logged as an unknown device');

-- -----------------------------------------------------------------------------
-- 4. Second-device banner
-- -----------------------------------------------------------------------------
select tests.act_in_session(:'mer', :'sess_a');
select is(public.device_nudge(), false, 'two devices: no banner');
select tests.reset_role();
delete from public.user_devices where id = :'dev_b';
select tests.act_in_session(:'mer', :'sess_a');
select is(public.device_nudge(), true, 'one device: the banner shows');
select public.set_device_nudge('later');
select is(public.device_nudge(), false, 'Remind Me Next Time: hidden');
select tests.reset_role();
select ok((select nudge_snoozed_until > now() and nudge_snoozed_until <= now() + interval '1 day' from public.user_keys where user_id = :'mer'),
  'until the start of the next calendar day');
update public.user_keys set nudge_snoozed_until = now() - interval '1 minute' where user_id = :'mer';
select tests.act_in_session(:'mer', :'sess_a');
select is(public.device_nudge(), true, 'the next day it shows again');
select public.set_device_nudge('never');
select is(public.device_nudge(), false, 'Never Show Again: hidden for good');
select public.set_device_nudge('show');
select is(public.device_nudge(), true, 'Show on Home: back again');
select public.set_device_nudge('later');
select public.set_device_nudge('show');
select is(public.device_nudge(), true, 'also while it was put off until tomorrow');
select public.set_device_nudge('never');
select throws_ok($$select public.set_device_nudge('sometimes')$$, '22023', null, 'another choice is refused');
select tests.reset_role();

-- -----------------------------------------------------------------------------
-- 5. Start Over (every device lost): a new device becomes the only one
-- -----------------------------------------------------------------------------
-- Meredith has the Mac (A, version 2) and a locked name; she loses it and starts over on a new device (D).
select tests.act_in_session(:'mer', :'sess_a');
select public.request_device_approval(:'pub_b', 'Old request', :'tag_b');
select tests.reset_role();
insert into public.patients (workspace_id, owner_user_id, code)
select m.workspace_id, :'mer', 'TST-001' from public.workspace_members m where m.user_id = :'mer' limit 1
returning id as pat \gset
insert into public.patient_details (patient_id, owner_user_id, locked, updated_at) values (:'pat', :'mer', 'v1.aaaa.bbbb', now());

-- No passkey on the account: the emailed code is needed first.
select tests.act_in_session(:'mer', :'sess_b');
select is(public.my_start_over_step(), 'code', 'no passkey: Start Over needs the emailed code');
select throws_ok(format('select public.start_over(%L, %L, 3, %L, %L, %L, %L)', :'pub_d', 'iPad', :'w3', :'proof3', :'box_c', :'tag_c'),
  '42501', 'start over needs the emailed code', 'Start Over without the code is refused');
select tests.reset_role();
-- The server checks the code (admin): wrong, then right.
select is(public.start_over_code_save(:'sess_b', :'mer', repeat('a', 64), 10, 60), 'sent', 'a code is saved (its hash)');
select is(public.start_over_code_save(:'sess_b', :'mer', repeat('a', 64), 10, 60), 'wait', 'not again right away');
select is(public.start_over_code_save(:'sess_c', :'mer', repeat('c', 64), 10, 60), 'sent', 'another login of mine gets its own code (not blocked by mine)');
-- One login resending again and again (each time past the one-minute wait) still hits the hourly limit.
select private.setting_int('devices.startOverCodesPerHour') as per_hour \gset
create function tests.resend_past_wait(p_session uuid, p_user uuid) returns text language plpgsql as $$
begin
  update private.start_over_codes set sent_at = sent_at - interval '2 minutes' where session_id = p_session;
  return public.start_over_code_save(p_session, p_user, repeat('d', 64), 10, 60);
end $$;
select tests.resend_past_wait(:'sess_c', :'mer') from generate_series(1, :per_hour - 2);  -- 2 sent above
select is(tests.resend_past_wait(:'sess_c', :'mer'), 'limit', 'at most devices.startOverCodesPerHour emails per person per hour, also from one login');
select is(public.start_over_code_save(gen_random_uuid(), :'mer', repeat('e', 64), 10, 60), 'limit', 'and from another login');
delete from private.start_over_codes where session_id = :'sess_c';
delete from private.start_over_code_sends;
select is(public.start_over_code_check(:'sess_b', repeat('b', 64), 5), 'wrong', 'a wrong code');
select is(public.start_over_code_check(:'sess_b', repeat('a', 64), 5), 'ok', 'the right code');
select tests.act_as(:'der');
select throws_ok($$select public.start_over_code_check(gen_random_uuid(), repeat('a', 64), 5)$$, '42501', null,
  'users can''t check codes themselves (server only)');
select tests.reset_role();

-- A passkey (even a passkey login) changes nothing: the code is still needed. Face ID is only for logging in.
insert into private.approved_passkeys (passkey_id, user_id, credential_id) values (gen_random_uuid(), :'mer', repeat('k', 20));
select gen_random_uuid() as sess_e \gset
insert into private.verified_sessions (session_id, user_id, how) values (:'sess_e', :'mer', 'passkey');
select tests.act_in_session(:'mer', :'sess_e');
select is(public.my_start_over_step(), 'code', 'a passkey login still needs the emailed code');
select tests.reset_role();
update public.user_keys set nudge_snoozed_until = now() + interval '1 hour' where user_id = :'mer'; -- Remind Me Next Time
select tests.act_in_session(:'mer', :'sess_b');
select is(public.my_start_over_step(), 'ready', 'the right code: Start Over may run');
select throws_ok(format('select public.start_over(%L, %L, 2, %L, %L, %L, %L)', :'pub_d', 'iPad', :'w3', :'proof3', :'box_c', :'tag_c'),
  '55000', 'key changed', 'Start Over must take the next key version');
select throws_ok(format('select public.start_over(%L, %L, 3, %L, %L, %L, %L)', :'pub_a', 'Mac', :'w3', :'proof3', :'box_c', :'tag_c'),
  '23505', null, 'a device that is already added can''t start over');
select is(public.start_over(:'pub_d', 'iPad', 3, :'w3', :'proof3', :'box_c', :'tag_c') is not null, true, 'Start Over works');
select is((select kind || ':' || key_version from public.this_device(:'pub_d')), 'known:3', 'the new device is known, version 3');
select is((select count(*) from public.my_device_keys()), 1::bigint, 'it is my only device');
select is((select session_ids from public.user_devices where public_key = :'pub_d'), array[:'sess_b'::uuid], 'its first session is remembered (logged out with it later)');
select tests.reset_role();
select is((select count(*) from public.patient_details where owner_user_id = :'mer'), 0::bigint, 'the old locked names are deleted');
select is((select count(*) from public.device_requests where user_id = :'mer'), 0::bigint, 'waiting requests are deleted');
select ok(exists (select 1 from private.revoked_sessions where session_id = :'sess_a'), 'the old device is logged out');
select ok(exists (select 1 from public.removed_devices where user_id = :'mer' and public_key = :'pub_a'), 'and learns it was removed');
select is((select device_name from public.schedule_notices where recipient_id = :'mer' and kind = 'start_over'), 'iPad',
  'a "started over" notice (and push) for my devices');
select is((select count(*) from private.start_over_codes where user_id = :'mer'), 0::bigint, 'the code is used up');
select is((select nudge_snoozed_until from public.user_keys where user_id = :'mer'), null, 'Start Over clears Remind Me Next Time');
select is((select nudge_off from public.user_keys where user_id = :'mer'), false, 'and Never Show Again (the banner shows: one device again)');

select * from finish();
rollback;
