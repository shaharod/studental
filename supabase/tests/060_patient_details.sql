-- Locked patient details (Revision 4): only the owner can read or write them, and only with the
-- current data-key version.
begin;
select plan(22);
update private.app_settings set value = 'true' where key = 'patients.namesOn'; -- names are saved here, whatever the switch says

select private.setting_int('patients.lockedMaxChars') as max_chars \gset
select repeat('A', 87) as pub_a, repeat('B', 87) as pub_b \gset
select 'w1.' || repeat('E', 87) || '.iv.sealed' as wrapped, repeat('P', 43) as proof, repeat('Q', 43) as proof_b \gset

-- Alice and Bob share a workspace; Carol is an outsider.
select tests.create_user('alice@test.local') as alice \gset
select tests.create_user('bob@test.local') as bob \gset
select tests.create_user('carol@test.local') as carol \gset
select tests.pair(:'alice', :'bob');

-- 1. Still no readable place for names or phones: only locked text.
select is(
  (select count(*) from information_schema.columns
   where table_schema = 'public' and table_name in ('patients', 'patient_details')
     and column_name in ('name', 'phone')),
  0::bigint, 'no plain name or phone column anywhere');
select hasnt_table('public', 'patient_sync', 'the recovery-key table is gone');

-- Alice has two patients.
select tests.act_as(:'alice');
select public.create_patient() as p1 \gset
select public.create_patient() as p2 \gset

-- 2. A device (and so a data key) must exist before saving.
select throws_ok(format('select public.save_patient_details(%L, %L, 1, %L)', :'p1', 'locked-1', :'proof'),
  '55000', null, 'saving details needs a device key');
select public.register_first_device(:'pub_a', 'Mac · Chrome', :'wrapped', :'proof', 's1.' || repeat('I', 16) || '.box', repeat('T', 43));

-- 3. Saving and replacing, with the current version only.
select lives_ok(format('select public.save_patient_details(%L, %L, 1, %L)', :'p1', 'locked-1', :'proof'), 'Alice saves locked details');
select public.save_patient_details(:'p1', 'locked-1b', 1, :'proof');
select public.save_patient_details(:'p2', 'locked-2', 1, :'proof');
select is((select locked from public.patient_details where patient_id = :'p1'), 'locked-1b',
  'saving again replaces (one row per patient)');
select is((select count(*) from public.patient_details), 2::bigint, 'Alice sees both her rows');
select throws_ok(format('select public.save_patient_details(%L, %L, 2, %L)', :'p1', 'locked-x', :'proof'),
  '55000', 'key changed', 'another key version is refused');

select throws_ok(format('select public.save_patient_details(%L, %L, 1, %L)', :'p1', 'locked-x', :'proof_b'),
  '42501', 'wrong key proof', 'saving without the key proof is refused');
select throws_ok(format('select public.remove_patient_details(%L, %L)', :'p1', :'proof_b'),
  '42501', 'wrong key proof', 'removing without the key proof is refused');
select throws_ok(format('select public.forget_this_device(%L, %L)', :'pub_a', :'proof_b'),
  '42501', 'wrong key proof', 'forgetting a device without the key proof is refused');

-- 4. Size limits (from the config).
select throws_ok(format('select public.save_patient_details(%L, %L, 1, %L)', :'p1', repeat('x', :max_chars + 1), :'proof'),
  '22023', null, 'locked text longer than the limit is refused');
select throws_ok(format('select public.save_patient_details(%L, %L, 1, %L)', :'p1', '', :'proof'),
  '22023', null, 'empty locked text is refused');

-- 5. No direct writes, even by the owner.
select throws_ok(format('insert into public.patient_details (patient_id, owner_user_id, locked) values (%L, %L, %L)',
  :'p1', :'alice', 'x'), '42501', null, 'no direct insert');
select throws_ok(format('update public.patient_details set locked = %L', 'x'), '42501', null, 'no direct update');
select tests.reset_role();

-- 6. The partner sees nothing (not even the locked text) and can't write Alice's rows.
select tests.act_as(:'bob');
select is((select count(*) from public.patient_details), 0::bigint, 'partner sees none of Alice''s locked details');
select public.register_first_device(:'pub_b', 'iPhone · Safari', :'wrapped', :'proof_b', 's1.' || repeat('I', 16) || '.box', repeat('T', 43));
select throws_ok(format('select public.save_patient_details(%L, %L, 1, %L)', :'p1', 'bob-was-here', :'proof_b'),
  '42501', null, 'partner can''t save details for Alice''s patient');
select public.remove_patient_details(:'p1', :'proof_b');
select tests.reset_role();
select is((select locked from public.patient_details where patient_id = :'p1'), 'locked-1b',
  'partner''s "remove" doesn''t touch Alice''s row');

-- 7. An outsider and a logged-out visitor see nothing.
select tests.act_as(:'carol');
select is((select count(*) from public.patient_details), 0::bigint, 'outsider sees nothing');
select tests.reset_role();
select tests.act_as_anon();
select throws_ok('select count(*) from public.patient_details', '42501', null, 'logged-out visitor is denied');
select tests.reset_role();

-- 8. Removing one; forgetting the last device removes the rest (nobody can open them any more).
select tests.act_as(:'alice');
select public.remove_patient_details(:'p2', :'proof');
select is((select count(*) from public.patient_details), 1::bigint, 'Alice removes one row');
select public.forget_this_device(:'pub_a', :'proof');
select is((select count(*) from public.patient_details), 0::bigint, 'the last device leaving removes the locked details');
select is((select kind from public.this_device(:'pub_a')), 'first', 'the next device starts fresh');
select tests.reset_role();

select * from finish();
rollback;
