-- Device keys (Revision 4): first device, approving a new one, removing one with a key change.
begin;
select plan(61);
update private.app_settings set value = 'true' where key = 'patients.namesOn'; -- names are saved here, whatever the switch says

select private.setting_int('devices.maxOpenRequests') as max_open \gset
select private.setting_int('devices.nameMaxLength') as name_max \gset
select repeat('A', 87) as pub_a, repeat('B', 87) as pub_b, repeat('C', 87) as pub_c,
       repeat('D', 87) as pub_d, repeat('Z', 87) as pub_z \gset
select 'w1.' || repeat('E', 87) || '.iv.sealed1' as w1, 'w1.' || repeat('E', 87) || '.iv.sealed2' as w2,
       repeat('P', 43) as proof, repeat('R', 43) as proof2, repeat('Q', 43) as bad,
       's1.' || repeat('I', 16) || '.box' as box, repeat('T', 43) as tag \gset

select gen_random_uuid() as sess_a, gen_random_uuid() as sess_b \gset

-- Act as Meredith in one login session (user tokens carry the session id).
create function tests.act_in_session(p_user uuid, p_session uuid) returns void
language plpgsql as $$
begin
  perform set_config('request.jwt.claims',
    jsonb_build_object('sub', p_user, 'role', 'authenticated', 'aal', 'aal1', 'sd_ok', true, 'session_id', p_session)::text, true);
  execute 'set local role authenticated';
end $$;

-- Meredith and Derek are partners; Cristina is an outsider.
select tests.create_user('meredith@test.local') as mer \gset
select tests.create_user('derek@test.local') as der \gset
select tests.create_user('cristina@test.local') as cri \gset
select tests.pair(:'mer', :'der');
insert into public.push_subscriptions (user_id, endpoint, p256dh, auth)
  values (:'mer', 'https://fcm.googleapis.com/fcm/send/test-mer', 'key', 'auth');

-- -----------------------------------------------------------------------------
-- 1. First device
-- -----------------------------------------------------------------------------
select tests.act_as(:'mer');
select is((select kind from public.this_device(:'pub_a')), 'first', 'no devices yet: first');
select throws_ok(format('select public.this_device(%L)', 'short'), '22023', null, 'a bad public key is refused');
select throws_ok(format('select public.register_first_device(%L, %L, %L, %L, %L, %L)', :'pub_a', 'Mac · Chrome', 'v1.x.y', :'proof', :'box', :'tag'),
  '22023', null, 'a bad wrapped key is refused');
select throws_ok(format('select public.register_first_device(%L, %L, %L, %L, %L, %L)', :'pub_a', repeat('x', :name_max + 1), :'w1', :'proof', :'box', :'tag'),
  '22023', null, 'a too long name is refused');
select throws_ok(format('select public.register_first_device(%L, %L, %L, %L, %L, %L)', :'pub_a', 'Go to evil.com', :'w1', :'proof', :'box', :'tag'),
  '22023', null, 'a web address in the name is refused');
select public.register_first_device(:'pub_a', 'Mac · Chrome', :'w1', :'proof', 's1.' || repeat('I', 16) || '.box', repeat('T', 43)) as dev_a \gset
select is((select key_version from public.user_keys), 1, 'first device starts version 1');
select is((select kind || ':' || key_version || ':' || wrapped from public.this_device(:'pub_a')),
  'known:1:' || :'w1', 'the first device is known, with its wrapped key');
select throws_ok(format('select public.register_first_device(%L, %L, %L, %L, %L, %L)', :'pub_b', 'iPhone · Safari', :'w1', :'proof', :'box', :'tag'),
  '23505', null, 'a second "first" device is refused once I have one');
select is((select kind from public.this_device(:'pub_b')), 'unknown', 'another device is unknown');

-- -----------------------------------------------------------------------------
-- 2. Asking and approving
-- -----------------------------------------------------------------------------
select request_id as req_b from public.request_device_approval(:'pub_b', 'iPhone · Safari', repeat('T', 43)) \gset
select is((select count(*) from public.my_device_requests()), 1::bigint, 'the request is waiting');
select request_id as req_b2 from public.request_device_approval(:'pub_b', 'iPhone · Safari', repeat('T', 43)) \gset
select is((select count(*) from public.my_device_requests()), 1::bigint, 'asking again replaces my request for the same key');
select isnt(:'req_b2'::uuid, :'req_b'::uuid, 'with a new id');
select throws_ok(format('select public.request_device_approval(%L, %L, %L)', :'pub_a', 'Mac', repeat('T', 43)), '23505', null,
  'an added device can''t ask again');

select throws_ok(format('select public.approve_device(%L, %L, %L, 1, %L, %L, %L)', :'req_b2', :'pub_z', :'w2', :'proof', :'box', :'tag'),
  '22023', null, 'a key that isn''t the request''s is refused');
select throws_ok(format('select public.approve_device(%L, %L, %L, 2, %L, %L, %L)', :'req_b2', :'pub_b', :'w2', :'proof', :'box', :'tag'),
  '55000', 'key changed', 'an old or future key version is refused');
select throws_ok(format('select public.approve_device(%L, %L, %L, 1, %L, %L, %L)', :'req_b2', :'pub_b', :'w2', :'bad', :'box', :'tag'),
  '42501', 'wrong key proof', 'approving without the key proof is refused (a password alone can''t add a device)');
select tests.reset_role();

-- Someone else can't approve Meredith's request.
select tests.act_as(:'der');
select is((select count(*) from public.my_device_requests()), 0::bigint, 'partner sees none of my requests');
select throws_ok(format('select public.approve_device(%L, %L, %L, 1, %L, %L, %L)', :'req_b2', :'pub_b', :'w2', :'proof', :'box', :'tag'),
  'P0002', null, 'partner can''t approve my request');
select tests.reset_role();

select tests.act_as(:'mer');
select is(public.approve_device(:'req_b2', :'pub_b', :'w2', 1, :'proof', 's1.' || repeat('I', 16) || '.box', repeat('T', 43)), 'iPhone · Safari', 'approved: returns the name');
select is((select kind || ':' || key_version from public.this_device(:'pub_b')), 'known:1', 'the new device is known');
select is((select count(*) from public.my_device_requests()), 0::bigint, 'the request is gone');
select is((select kind || ':' || device_name || ':' || read::text from public.my_inbox_notices() where kind = 'device_added'),
  'device_added:iPhone · Safari:false', 'a "New device added" notice, unread');
select tests.reset_role();
select is((select count(*) from private.push_queue q where q.user_id = :'mer' and q.kind = 'schedule_notice'), 1::bigint,
  'and a push is queued');
select is((select count(*) from public.audit_log where actor_user_id = :'mer' and action = 'device_add'), 2::bigint,
  'both additions are in the audit log');

-- An expired request is refused (and removed on read).
select tests.act_as(:'mer');
select request_id as req_c from public.request_device_approval(:'pub_c', 'iPad · Safari', repeat('T', 43)) \gset
select tests.reset_role();
update public.device_requests set expires_at = now() - interval '1 second' where id = :'req_c';
select tests.act_as(:'mer');
select throws_ok(format('select public.approve_device(%L, %L, %L, 1, %L, %L, %L)', :'req_c', :'pub_c', :'w2', :'proof', :'box', :'tag'),
  'P0002', null, 'an expired request is refused');
select tests.reset_role();
select tests.act_as(:'mer');
select is((select count(*) from public.my_device_requests()), 0::bigint, 'expired requests are not listed');
select tests.reset_role();
select is((select count(*) from public.device_requests where user_id = :'mer'), 0::bigint, 'and removed on read');

-- Too many open requests.
select tests.act_as(:'mer');
select public.request_device_approval(repeat(chr(70 + i), 87), 'Phone', repeat('T', 43)) from generate_series(1, :max_open) i;
select throws_ok(format('select public.request_device_approval(%L, %L, %L)', repeat('Y', 87), 'Phone', repeat('T', 43)),
  '54000', null, 'no more open requests than the limit');

-- -----------------------------------------------------------------------------
-- 3. Renaming, reading
-- -----------------------------------------------------------------------------
select public.rename_device(:'dev_a', '  Work   Mac ');
select is((select name from public.user_devices where id = :'dev_a'), 'Work Mac', 'renamed (spaces tidied)');
select tests.reset_role();

select tests.act_as(:'der');
select is((select count(*) from public.user_devices), 0::bigint, 'partner sees none of my devices');
select is((select count(*) from public.user_keys), 0::bigint, 'partner sees no key version of mine');
select throws_ok(format('select public.rename_device(%L, %L)', :'dev_a', 'Mine now'), 'P0002', null,
  'partner can''t rename my device');
select is((select kind from public.this_device(:'pub_a')), 'first', 'my key means nothing on the partner''s account');
select tests.reset_role();

select tests.act_as(:'cri');
select is((select count(*) from public.user_devices) + (select count(*) from public.device_requests), 0::bigint,
  'outsider sees nothing');
select tests.reset_role();
select tests.act_as_anon();
select throws_ok('select count(*) from public.user_devices', '42501', null, 'logged-out visitor is denied');
select throws_ok(format('select public.this_device(%L)', :'pub_a'), '42501', null, 'logged-out visitor can''t ask');
select tests.reset_role();

-- No direct writes, and removed_devices isn't readable at all.
select tests.act_as(:'mer');
select throws_ok(format('update public.user_devices set wrapped_key = %L', :'w1'), '42501', null, 'no direct update');
select throws_ok('select count(*) from public.removed_devices', '42501', null, 'removed keys are not readable');

-- Download My Data lists my devices (names and dates), never keys.
select is((select jsonb_agg(e ->> 'name' order by e ->> 'name' collate "C") from jsonb_array_elements(public.my_data_export() -> 'devices') e),
  '["Work Mac", "iPhone · Safari"]'::jsonb, 'the export lists my devices');
select ok(public.my_data_export()::text not like '%' || :'pub_a' || '%' and public.my_data_export()::text not like '%w1.%',
  'the export has no keys');

-- -----------------------------------------------------------------------------
-- 4. Removing a device = a new key version, all at once
-- -----------------------------------------------------------------------------
select public.create_patient() as p1 \gset
select public.create_patient() as p2 \gset
select public.save_patient_details(:'p1', 'locked-1', 1, :'proof');
select public.save_patient_details(:'p2', 'locked-2', 1, :'proof');
select id as dev_b from public.user_devices where public_key = :'pub_b' \gset

-- Device B is used in its own login session; the server notes it.
select tests.reset_role();
insert into auth.sessions (id, user_id) values (:'sess_a', :'mer'), (:'sess_b', :'mer');
select tests.act_in_session(:'mer', :'sess_b');
select is((select kind from public.this_device(:'pub_b')), 'known', 'device B checks in from its session');
select tests.reset_role();
select is((select session_id from public.user_devices where id = :'dev_b'), :'sess_b'::uuid, 'its session is noted');
select tests.act_as(:'mer');

select throws_ok(format('select public.remove_device_and_rotate(%L, 2, %L, %L, repeat(''P'', 43), repeat(''R'', 43))', :'dev_b',
    jsonb_build_array(jsonb_build_object('deviceId', :'dev_a', 'wrapped', :'w2', 'box', 's1.' || repeat('I', 16) || '.box', 'tag', repeat('T', 43))),
    jsonb_build_array(jsonb_build_object('patientId', :'p1', 'locked', 'new-1'))),
  '55000', null, 'refused if a patient''s details are missing');
select throws_ok(format('select public.remove_device_and_rotate(%L, 2, %L, %L, repeat(''P'', 43), repeat(''R'', 43))', :'dev_b', '[]',
    jsonb_build_array(jsonb_build_object('patientId', :'p1', 'locked', 'new-1'), jsonb_build_object('patientId', :'p2', 'locked', 'new-2'))),
  '55000', null, 'refused if a remaining device has no new key');
select throws_ok(format('select public.remove_device_and_rotate(%L, 2, %L, %L, repeat(''P'', 43), repeat(''R'', 43))', :'dev_b',
    jsonb_build_array(jsonb_build_object('deviceId', :'dev_a', 'wrapped', :'w2', 'box', 's1.' || repeat('I', 16) || '.box', 'tag', repeat('T', 43)), jsonb_build_object('deviceId', :'dev_b', 'wrapped', :'w2', 'box', 's1.' || repeat('I', 16) || '.box', 'tag', repeat('T', 43))),
    jsonb_build_array(jsonb_build_object('patientId', :'p1', 'locked', 'new-1'), jsonb_build_object('patientId', :'p2', 'locked', 'new-2'))),
  '55000', null, 'refused if the removed device gets a new key');
select throws_ok(format('select public.remove_device_and_rotate(%L, 3, %L, %L, repeat(''P'', 43), repeat(''R'', 43))', :'dev_b',
    jsonb_build_array(jsonb_build_object('deviceId', :'dev_a', 'wrapped', :'w2', 'box', 's1.' || repeat('I', 16) || '.box', 'tag', repeat('T', 43))),
    jsonb_build_array(jsonb_build_object('patientId', :'p1', 'locked', 'new-1'), jsonb_build_object('patientId', :'p2', 'locked', 'new-2'))),
  '55000', 'key changed', 'refused if the version isn''t the next one');
select throws_ok(format('select public.remove_device_and_rotate(%L, 2, %L, %L, %L, %L)', :'dev_b',
    jsonb_build_array(jsonb_build_object('deviceId', :'dev_a', 'wrapped', :'w2', 'box', 's1.' || repeat('I', 16) || '.box', 'tag', repeat('T', 43))),
    jsonb_build_array(jsonb_build_object('patientId', :'p1', 'locked', 'new-1'), jsonb_build_object('patientId', :'p2', 'locked', 'new-2')),
    :'bad', :'bad'),
  '42501', 'wrong key proof', 'refused without the current key proof');
select is((select locked from public.patient_details where patient_id = :'p1'), 'locked-1', 'nothing changed after refusals');

select lives_ok(format('select public.remove_device_and_rotate(%L, 2, %L, %L, repeat(''P'', 43), repeat(''R'', 43))', :'dev_b',
    jsonb_build_array(jsonb_build_object('deviceId', :'dev_a', 'wrapped', :'w2', 'box', 's1.' || repeat('I', 16) || '.box', 'tag', repeat('T', 43))),
    jsonb_build_array(jsonb_build_object('patientId', :'p1', 'locked', 'new-1'), jsonb_build_object('patientId', :'p2', 'locked', 'new-2'))),
  'the full set is accepted');
select tests.reset_role();
select is((select count(*) from auth.sessions where id = :'sess_b'), 0::bigint, 'the removed device''s session is ended');
select is((select count(*) from auth.sessions where id = :'sess_a'), 1::bigint, 'other sessions stay');
select tests.act_in_session(:'mer', :'sess_b');
select is((select count(*) from public.user_devices), 0::bigint, 'the removed device''s token sees nothing any more');
select throws_ok('select public.create_patient()', '42501', null, '... and can''t write');
select is((select kind from public.this_device(:'pub_b')), 'removed', '... but still learns it was removed');
select tests.reset_role();
select tests.act_in_session(:'mer', :'sess_a');
select is((select count(*) from public.user_devices), 1::bigint, 'another session of mine still works');
select tests.reset_role();
select tests.act_as(:'mer');
select is((select kind || ':' || key_version || ':' || wrapped from public.this_device(:'pub_a')), 'known:2:' || :'w2',
  'the remaining device has the new version');
select is((select string_agg(locked, ',' order by locked) from public.patient_details), 'new-1,new-2', 'details re-locked');
select is((select kind from public.this_device(:'pub_b')), 'removed', 'the removed device learns it was removed');
select throws_ok(format('select public.save_patient_details(%L, %L, 1, %L)', :'p1', 'old-key', :'proof'), '55000', 'key changed',
  'saving with the old version is refused');
select throws_ok(format('select public.save_patient_details(%L, %L, 2, %L)', :'p1', 'old-proof', :'proof'), '42501', 'wrong key proof',
  'the old key''s proof no longer works');
select lives_ok(format('select public.save_patient_details(%L, %L, 2, %L)', :'p1', 'new-1b', :'proof2'),
  'the new key''s proof works');
select tests.reset_role();

select * from finish();
rollback;
