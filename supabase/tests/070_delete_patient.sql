-- Deleting one of my patients (stage B3): owner only, never with upcoming appointments.
begin;
select plan(12);
update private.app_settings set value = 'true' where key = 'patients.namesOn'; -- names are saved here, whatever the switch says

create or replace function tests.slot(n integer) returns timestamptz
language sql stable security definer set search_path = '' as $$
  select (timestamp '2030-01-06 00:00' at time zone private.setting_text('calendar.timeZone'))
         + make_interval(mins => n * private.setting_int('appointment.gridMin'))
$$;
grant execute on function tests.slot(integer) to authenticated;
select private.setting_int('appointment.minDurationMin') / private.setting_int('appointment.gridMin') as d \gset

-- Alice and Bob share a workspace; Carol is an outsider.
select tests.create_user('alice@test.local') as alice \gset
select tests.create_user('bob@test.local') as bob \gset
select tests.create_user('carol@test.local') as carol \gset
select workspace_id as ws from public.workspace_members where user_id = :'alice' \gset
select tests.pair(:'alice', :'bob');

-- Both are free; Alice books a patient with Bob assisting.
select tests.act_as(:'bob');
select public.add_availability(tests.slot(0), tests.slot(40));
select tests.act_as(:'alice');
select public.add_availability(tests.slot(0), tests.slot(40));
select public.create_appointment('patient', tests.slot(0), tests.slot(:d), 'main', null, :'bob', 'Filling') as upcoming \gset
select patient_id as p from public.appointments where id = :'upcoming' \gset
select public.register_first_device(repeat('A', 87), 'Mac · Chrome', 'w1.' || repeat('A', 87) || '.iv.sealed', repeat('P', 43), 's1.' || repeat('I', 16) || '.box', repeat('T', 43));
select public.save_patient_details(:'p', 'locked-1', 1, repeat('P', 43));
select tests.reset_role();

-- 1. Not the owner: the partner and an outsider can't delete.
select tests.act_as(:'bob');
select throws_ok(format('select public.delete_my_patient(%L)', :'p'), '42501', null, 'the partner can''t delete Alice''s patient');
select tests.act_as(:'carol');
select throws_ok(format('select public.delete_my_patient(%L)', :'p'), '42501', null, 'an outsider can''t delete it');
select tests.reset_role();

-- 2. An upcoming appointment blocks the delete.
select tests.act_as(:'alice');
select throws_ok(format('select public.delete_my_patient(%L)', :'p'), '55006', null, 'refused while an appointment is upcoming');
-- Cancelled appointments don't block.
select public.cancel_appointment(:'upcoming');
select tests.reset_role();

-- A past appointment (moved into the past directly, as the app can't book there).
select tests.act_as(:'alice');
select public.create_appointment('patient', tests.slot(20), tests.slot(20 + :d), 'main', :'p', :'bob', 'Check-up') as past \gset
select tests.reset_role();
update public.appointments set starts_at = starts_at - interval '10 years', ends_at = ends_at - interval '10 years'
where id = :'past';

-- 3. Now it works, and takes the appointments and the locked details with it.
select tests.act_as(:'alice');
select lives_ok(format('select public.delete_my_patient(%L)', :'p'), 'Alice deletes her patient');
select tests.reset_role();
select is((select count(*) from public.patients where id = :'p'), 0::bigint, 'the patient is gone');
select is((select count(*) from public.appointments where patient_id = :'p'), 0::bigint, 'its past and cancelled appointments are gone');
select is((select count(*) from public.appointment_participants where appointment_id in (:'upcoming', :'past')),
  0::bigint, 'nobody is left in them (partner included)');
select is((select count(*) from public.patient_details where patient_id = :'p'), 0::bigint, 'the locked name and phone are gone');

-- 4. Only Alice sees that it was deleted (so her other devices forget the name).
select tests.act_as(:'alice');
select is((select count(*) from public.deleted_patients where patient_id = :'p'), 1::bigint, 'Alice sees the deleted id');
select tests.act_as(:'bob');
select is((select count(*) from public.deleted_patients), 0::bigint, 'the partner doesn''t');
select throws_ok(format('insert into public.deleted_patients (patient_id, owner_user_id) values (%L, %L)', :'p', :'bob'),
  '42501', null, 'no direct writes');
select tests.reset_role();

-- 5. Deleting again: it no longer exists.
select tests.act_as(:'alice');
select throws_ok(format('select public.delete_my_patient(%L)', :'p'), '42501', null, 'a deleted patient can''t be deleted twice');
select tests.reset_role();

select * from finish();
rollback;
