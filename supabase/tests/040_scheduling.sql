-- Scheduling rules enforced by the database.
-- Times are built from the configured grid ("slot n" = n grid steps after local
-- midnight on a future day), so no specific grid or duration is assumed.
begin;
select plan(17);

create or replace function tests.slot(n integer) returns timestamptz
language sql stable security definer set search_path = '' as $$
  select (timestamp '2030-01-06 00:00' at time zone private.setting_text('calendar.timeZone'))
         + make_interval(mins => n * private.setting_int('appointment.gridMin'))
$$;
-- Shortest allowed appointment, in grid steps.
select private.setting_int('appointment.minDurationMin') / private.setting_int('appointment.gridMin') as d \gset
grant execute on function tests.slot(integer) to authenticated;
select private.setting_text('patients.codePrefix') as prefix \gset

-- Alice and Bob share a workspace; Carol is an outsider.
select tests.create_user('alice@test.local') as alice \gset
select tests.create_user('bob@test.local') as bob \gset
select tests.create_user('carol@test.local') as carol \gset
select workspace_id as ws from public.workspace_members where user_id = :'alice' \gset
select tests.pair(:'alice', :'bob');

-- 0. The server has no place for patient names or phones.
select is(
  (select count(*) from information_schema.columns
   where table_schema = 'public' and table_name = 'patients' and column_name in ('name', 'phone')),
  0::bigint, 'patients table has no name or phone column');

-- Availability: Alice slots 0..20, Bob slots 0..10.
select tests.act_as(:'alice');
select public.add_availability(tests.slot(0), tests.slot(10));
select public.add_availability(tests.slot(10), tests.slot(20));
select is((select count(*) from public.availability where user_id = :'alice'), 1::bigint,
          'touching availability blocks are merged into one');
-- Any minute is allowed (migration 23: no grid rule any more).
select lives_ok(
  format('select public.add_availability(%L::timestamptz + interval ''7 minutes'', %L::timestamptz + interval ''7 minutes'')', tests.slot(30), tests.slot(31)),
  'availability at any minute (e.g. :07) is accepted');
select tests.reset_role();
delete from public.availability where user_id = :'alice' and lower(during) = tests.slot(30) + interval '7 minutes';
select tests.act_as(:'alice');
select tests.reset_role();
select tests.act_as(:'bob');
select public.add_availability(tests.slot(0), tests.slot(10));
select tests.reset_role();

-- Patient appointment, Alice main + Bob assistant, inside both availabilities.
select tests.act_as(:'alice');
select public.create_appointment('patient', tests.slot(0), tests.slot(:d), 'main', null, :'bob') as appt \gset
select is((select count(*) from public.appointment_participants where appointment_id = :'appt'), 2::bigint,
          'the partner I picked is added as assistant');
select ok((select p.code like :'prefix' || '%'
           from public.appointments a join public.patients p on p.id = a.patient_id where a.id = :'appt'),
          'a new patient gets a code with the configured prefix');

-- Double-booking Alice is impossible.
select throws_ok(
  format('select public.create_appointment(''patient'', %L, %L)', tests.slot(0), tests.slot(:d)),
  '23P01', null, 'an overlapping appointment is rejected');

-- Bob isn't available at slot 15: a patient appointment with him there is rejected...
select throws_ok(
  format('select public.create_appointment(''patient'', %L, %L, ''main'', null, %L)', tests.slot(15), tests.slot(15 + :d), :'bob'),
  '23514', null, 'patient appointment outside the partner''s availability is rejected');
-- ...but without the partner it's fine.
select lives_ok(
  format('select public.create_appointment(''patient'', %L, %L, ''main'', null, null)', tests.slot(15), tests.slot(15 + :d)),
  'patient appointment without partner needs only my availability');

-- A personal event needs no availability at all.
select lives_ok(
  format('select public.create_appointment(''personal'', %L, %L)', tests.slot(40), tests.slot(40 + :d)),
  'personal event outside availability is allowed');

-- Moving / resizing.
select lives_ok(
  format('select public.move_appointment(%L, %L, %L)', :'appt', tests.slot(2), tests.slot(2 + :d)),
  'moving within both availabilities works');
select throws_ok(
  format('select public.move_appointment(%L, %L, %L)', :'appt', tests.slot(9), tests.slot(11 + :d)),
  '23514', null, 'resizing past the partner''s availability is rejected');
select throws_ok(
  format('select public.move_appointment(%L, %L, %L)', :'appt', tests.slot(15), tests.slot(15 + :d)),
  '23P01', null, 'moving onto another appointment is rejected');

-- Removing availability under an appointment is refused.
select throws_ok(
  format('select public.remove_availability(%L, %L)', tests.slot(2), tests.slot(3)),
  '23514', null, 'cannot remove availability under your appointment');

-- Cancelling frees the time.
select public.cancel_appointment(:'appt');
select lives_ok(
  format('select public.create_appointment(''patient'', %L, %L)', tests.slot(2), tests.slot(2 + :d)),
  'a cancelled appointment no longer blocks the time');

-- Clients can't write tables directly.
select throws_ok(
  format($$insert into public.appointments (workspace_id, kind, owner_user_id, starts_at, ends_at, created_by)
           values (%L, 'personal', %L, %L, %L, %L)$$, :'ws', :'alice', tests.slot(50), tests.slot(51), :'alice'),
  '42501', null, 'direct inserts into appointments are blocked');
select tests.reset_role();

-- The partner sees patient codes; the outsider sees nothing.
select tests.act_as(:'bob');
select ok((select count(*) from public.patients) > 0, 'the partner can see patient codes');
select tests.reset_role();
select tests.act_as(:'carol');
select is(
  (select count(*) from public.appointments) + (select count(*) from public.patients)
    + (select count(*) from public.availability),
  0::bigint, 'an outsider sees no appointments, patients or availability');
select tests.reset_role();

select * from finish();
rollback;
