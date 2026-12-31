-- The switch for patient names (config patients.namesOn): off = the server takes no names, not even locked ones.
begin;
select plan(4);

select repeat('A', 87) as pub, 'w1.' || repeat('E', 87) || '.iv.sealed' as wrapped, repeat('P', 43) as proof \gset
select tests.create_user('meredith@test.local') as mer \gset
select tests.act_as(:'mer');
select public.create_patient() as p \gset
select public.register_first_device(:'pub', 'Mac', :'wrapped', :'proof', 's1.' || repeat('I', 16) || '.box', repeat('T', 43));
select tests.reset_role();

update private.app_settings set value = 'false' where key = 'patients.namesOn';
select tests.act_as(:'mer');
select throws_ok(format('select public.save_patient_details(%L, %L, 1, %L)', :'p', 'locked-1', :'proof'),
  '0A000', 'patient names are off', 'off: saving is refused, with a valid key too');
select lives_ok('select public.create_patient()', 'off: a patient still gets a code');
select tests.reset_role();
select is((select count(*) from public.patient_details where owner_user_id = :'mer'), 0::bigint, 'nothing was saved');

update private.app_settings set value = 'true' where key = 'patients.namesOn';
select tests.act_as(:'mer');
select lives_ok(format('select public.save_patient_details(%L, %L, 1, %L)', :'p', 'locked-1', :'proof'), 'on: it is saved');
select tests.reset_role();

select * from finish();
rollback;
