-- Duplicate patients: merging two of my patients, and "not the same person" marks (migration 13).
begin;
select plan(17);
update private.app_settings set value = 'true' where key = 'patients.namesOn'; -- names are saved here, whatever the switch says

create or replace function tests.slot(n integer) returns timestamptz
language sql stable security definer set search_path = '' as $$
  select (timestamp '2030-01-06 00:00' at time zone private.setting_text('calendar.timeZone'))
         + make_interval(mins => n * private.setting_int('appointment.gridMin'))
$$;
grant execute on function tests.slot(integer) to authenticated;
select private.setting_int('appointment.minDurationMin') / private.setting_int('appointment.gridMin') as d \gset

-- Alice and Bob share a workspace. Alice has two patients (P1, P2) and Bob one (P3).
select tests.create_user('alice@test.local') as alice \gset
select tests.create_user('bob@test.local') as bob \gset
select workspace_id as ws from public.workspace_members where user_id = :'alice' \gset
select tests.pair(:'alice', :'bob');

select tests.act_as(:'bob');
select public.add_availability(tests.slot(0), tests.slot(40));
select public.create_appointment('patient', tests.slot(30), tests.slot(30 + :d), 'main', null, null, 'Crown') as b1 \gset
select patient_id as p3 from public.appointments where id = :'b1' \gset
select tests.act_as(:'alice');
select public.add_availability(tests.slot(0), tests.slot(40));
select public.create_appointment('patient', tests.slot(0), tests.slot(:d), 'main', null, :'bob', 'Filling') as a1 \gset
select patient_id as p1 from public.appointments where id = :'a1' \gset
select public.create_appointment('patient', tests.slot(10), tests.slot(10 + :d), 'main', null, :'bob', 'Check-up') as a2 \gset
select patient_id as p2 from public.appointments where id = :'a2' \gset
select public.create_appointment('patient', tests.slot(20), tests.slot(20 + :d), 'main', :'p2', null, 'Scaling') as a3 \gset
select public.cancel_appointment(:'a3');
select public.register_first_device(repeat('A', 87), 'Mac · Chrome', 'w1.' || repeat('A', 87) || '.iv.sealed', repeat('P', 43), 's1.' || repeat('I', 16) || '.box', repeat('T', 43));
select public.save_patient_details(:'p2', 'locked-2', 1, repeat('P', 43));
select tests.reset_role();

-- 1. Who may mark and merge.
select tests.act_as(:'bob');
select throws_ok(format('select public.merge_my_patients(%L, %L)', :'p1', :'p2'), '42501', null, 'the partner can''t merge Alice''s patients');
select throws_ok(format('select public.set_patients_not_same(%L, %L, true)', :'p1', :'p2'), '42501', null, 'the partner can''t mark them');
select tests.act_as(:'alice');
select throws_ok(format('select public.merge_my_patients(%L, %L)', :'p1', :'p3'), '42501', null, 'Alice can''t merge in Bob''s patient');
select throws_ok(format('select public.merge_my_patients(%L, %L)', :'p1', :'p1'), '22023', null, 'a patient can''t be merged with itself');

-- 2. "Not the same person": one row per pair, whatever the order; only I see it; it can be taken off.
select lives_ok(format('select public.set_patients_not_same(%L, %L, true)', :'p2', :'p1'), 'Alice marks P1/P2 as not the same');
select lives_ok(format('select public.set_patients_not_same(%L, %L, true)', :'p1', :'p2'), 'marking again (other order) is fine');
select is((select count(*) from public.patient_not_same), 1::bigint, 'one row for the pair');
select tests.act_as(:'bob');
select is((select count(*) from public.patient_not_same), 0::bigint, 'Bob sees none of Alice''s marks');
select tests.act_as(:'alice');
select lives_ok(format('select public.set_patients_not_same(%L, %L, false)', :'p1', :'p2'), 'Alice takes the mark off');
select is((select count(*) from public.patient_not_same), 0::bigint, 'the mark is gone');
select public.set_patients_not_same(:'p1', :'p2', true);
-- P4 (no appointments) is marked not the same as P2; after merging P2 into P1, that mark applies to P1.
select public.create_patient() as p4 \gset
select public.set_patients_not_same(:'p2', :'p4', true);

-- 3. Merging P2 into P1: every appointment moves (upcoming and cancelled), P2 goes, with its details and marks.
select lives_ok(format('select public.merge_my_patients(%L, %L)', :'p1', :'p2'), 'Alice merges P2 into P1');
select tests.reset_role();
select is((select count(*) from public.appointments where id in (:'a1', :'a2', :'a3') and patient_id = :'p1'),
  3::bigint, 'all three appointments now belong to P1, with the same ids');
select is((select count(*) from public.appointment_participants where appointment_id = :'a2' and is_active),
  2::bigint, 'Bob is still in the moved appointment');
select is((select count(*) from public.patients where id = :'p2'), 0::bigint, 'P2 is gone');
select is((select count(*) from public.patient_details where patient_id = :'p2') +
          (select count(*) from public.patient_not_same where :'p2' in (patient_a, patient_b)),
  0::bigint, 'its locked details and old marks are gone');
select is((select count(*) from public.patient_not_same where patient_a = least(:'p1'::uuid, :'p4'::uuid)
          and patient_b = greatest(:'p1'::uuid, :'p4'::uuid)), 1::bigint, 'its "not the same as P4" mark now applies to P1');
select is((select count(*) from public.deleted_patients where patient_id = :'p2' and owner_user_id = :'alice'),
  1::bigint, 'my other devices are told to forget P2');

select * from finish();
rollback;
