-- Deleting a patient together with their upcoming appointments (migration 9).
begin;
select plan(9);
update private.app_settings set value = 'true' where key = 'patients.namesOn'; -- names are saved here, whatever the switch says

create or replace function tests.slot(n integer) returns timestamptz
language sql stable security definer set search_path = '' as $$
  select (timestamp '2030-01-06 00:00' at time zone private.setting_text('calendar.timeZone'))
         + make_interval(mins => n * private.setting_int('appointment.gridMin'))
$$;
grant execute on function tests.slot(integer) to authenticated;
select private.setting_int('appointment.minDurationMin') / private.setting_int('appointment.gridMin') as d \gset

-- Alice and Bob share a workspace.
select tests.create_user('alice@test.local') as alice \gset
select tests.create_user('bob@test.local') as bob \gset
select workspace_id as ws from public.workspace_members where user_id = :'alice' \gset
select tests.pair(:'alice', :'bob');

select tests.act_as(:'bob');
select public.add_availability(tests.slot(0), tests.slot(40));
select tests.act_as(:'alice');
select public.add_availability(tests.slot(0), tests.slot(40));
-- Two upcoming appointments for one patient, Bob assisting.
select public.create_appointment('patient', tests.slot(0), tests.slot(:d), 'main', null, :'bob', 'Filling') as a1 \gset
select patient_id as p from public.appointments where id = :'a1' \gset
select public.create_appointment('patient', tests.slot(10), tests.slot(10 + :d), 'main', :'p', :'bob', 'Check-up') as a2 \gset
select public.register_first_device(repeat('A', 87), 'Mac · Chrome', 'w1.' || repeat('A', 87) || '.iv.sealed', repeat('P', 43), 's1.' || repeat('I', 16) || '.box', repeat('T', 43));
select public.save_patient_details(:'p', 'locked-1', 1, repeat('P', 43));
select tests.reset_role();

-- 1. Without asking to cancel, upcoming appointments still refuse (as before).
select tests.act_as(:'alice');
select throws_ok(format('select public.delete_my_patient(%L)', :'p'), '55006', null, 'still refused by default');
select throws_ok(format('select public.delete_my_patient(%L, false)', :'p'), '55006', null, 'refused with cancel_upcoming = false');
select tests.reset_role();

-- 2. The partner still can't, even asking to cancel.
select tests.act_as(:'bob');
select throws_ok(format('select public.delete_my_patient(%L, true)', :'p'), '42501', null, 'the partner can''t delete Alice''s patient');
select tests.reset_role();

-- 3. An upcoming appointment someone else owns always refuses (never cancel my partner's appointment).
update public.appointments set owner_user_id = :'bob' where id = :'a2';
select tests.act_as(:'alice');
select throws_ok(format('select public.delete_my_patient(%L, true)', :'p'), '55000', null, 'refused while the partner owns an upcoming one');
select tests.reset_role();
update public.appointments set owner_user_id = :'alice' where id = :'a2';

-- 4. Asking to cancel: the patient, both appointments, everyone in them and the locked details go together.
select tests.act_as(:'alice');
select lives_ok(format('select public.delete_my_patient(%L, true)', :'p'), 'Alice deletes the patient and cancels the appointments');
select tests.reset_role();
select is((select count(*) from public.patients where id = :'p'), 0::bigint, 'the patient is gone');
select is((select count(*) from public.appointments where id in (:'a1', :'a2')), 0::bigint, 'the upcoming appointments are gone');
select is((select count(*) from public.appointment_participants where appointment_id in (:'a1', :'a2')),
  0::bigint, 'they are off Bob''s calendar too');
select is((select count(*) from public.patient_details where patient_id = :'p'), 0::bigint, 'the locked name and phone are gone');

select * from finish();
rollback;
