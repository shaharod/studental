-- Locked patient details (Revision 3): only the owner can read or write them.
begin;
select plan(20);

select private.setting_int('patients.lockedMaxChars') as max_chars \gset

-- Alice and Bob share a workspace; Carol is an outsider.
select tests.create_user('alice@test.local') as alice \gset
select tests.create_user('bob@test.local') as bob \gset
select tests.create_user('carol@test.local') as carol \gset
select workspace_id as ws from public.workspace_members where user_id = :'alice' \gset
delete from public.workspace_members where user_id = :'bob';
insert into public.workspace_members (workspace_id, user_id, status) values (:'ws', :'bob', 'active');

-- 1. Still no readable place for names or phones: only locked text.
select is(
  (select count(*) from information_schema.columns
   where table_schema = 'public' and table_name in ('patients', 'patient_details', 'patient_sync')
     and column_name in ('name', 'phone')),
  0::bigint, 'no plain name or phone column anywhere');

-- Alice has a patient.
select tests.act_as(:'alice');
select public.create_patient() as p1 \gset
select public.create_patient() as p2 \gset

-- 2. Sync must be on before saving.
select throws_ok(format('select public.save_patient_details(%L, %L)', :'p1', 'locked-1'),
  '55000', null, 'saving details needs sync to be on');

-- 3. Turning sync on, only once.
select lives_ok($$select public.start_patient_sync('check-alice')$$, 'Alice turns sync on');
select throws_ok($$select public.start_patient_sync('check-again')$$,
  '23505', null, 'sync can''t be turned on twice (reset first)');
select is((select key_check from public.patient_sync), 'check-alice', 'Alice sees her key check');

-- 4. Saving and replacing.
select lives_ok(format('select public.save_patient_details(%L, %L)', :'p1', 'locked-1'), 'Alice saves locked details');
select public.save_patient_details(:'p1', 'locked-1b');
select public.save_patient_details(:'p2', 'locked-2');
select is((select locked from public.patient_details where patient_id = :'p1'), 'locked-1b',
  'saving again replaces (one row per patient)');
select is((select count(*) from public.patient_details), 2::bigint, 'Alice sees both her rows');

-- 5. Size limits (from the config).
select throws_ok(format('select public.save_patient_details(%L, %L)', :'p1', repeat('x', :max_chars + 1)),
  '22023', null, 'locked text longer than the limit is refused');
select throws_ok(format('select public.save_patient_details(%L, %L)', :'p1', ''),
  '22023', null, 'empty locked text is refused');

-- 6. No direct writes, even by the owner.
select throws_ok(format('insert into public.patient_details (patient_id, owner_user_id, locked) values (%L, %L, %L)',
  :'p1', :'alice', 'x'), '42501', null, 'no direct insert');
select throws_ok(format('update public.patient_details set locked = %L', 'x'), '42501', null, 'no direct update');
select tests.reset_role();

-- 7. The partner sees nothing (not even the locked text) and can't write Alice's rows.
select tests.act_as(:'bob');
select is((select count(*) from public.patient_details), 0::bigint, 'partner sees none of Alice''s locked details');
select is((select count(*) from public.patient_sync), 0::bigint, 'partner doesn''t see Alice''s key check');
select public.start_patient_sync('check-bob');
select throws_ok(format('select public.save_patient_details(%L, %L)', :'p1', 'bob-was-here'),
  '42501', null, 'partner can''t save details for Alice''s patient');
select public.remove_patient_details(:'p1');
select tests.reset_role();
select is((select locked from public.patient_details where patient_id = :'p1'), 'locked-1b',
  'partner''s "remove" doesn''t touch Alice''s row');

-- 8. An outsider and a logged-out visitor see nothing.
select tests.act_as(:'carol');
select is((select count(*) from public.patient_details), 0::bigint, 'outsider sees nothing');
select tests.reset_role();
select tests.act_as_anon();
select throws_ok('select count(*) from public.patient_details', '42501', null, 'logged-out visitor is denied');
select tests.reset_role();

-- 9. Removing one, then starting over.
select tests.act_as(:'alice');
select public.remove_patient_details(:'p2');
select is((select count(*) from public.patient_details), 1::bigint, 'Alice removes one row');
select public.reset_patient_sync();
select ok((select count(*) from public.patient_details) = 0 and (select count(*) from public.patient_sync) = 0,
  'start over removes the key check and all locked details');
select tests.reset_role();

select * from finish();
rollback;
