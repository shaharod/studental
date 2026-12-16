-- Offline changes (migration 20, O2): a change sent twice counts once.
--   * a log entry with a device-made id: the second insert with that id fails (the server
--     action then treats it as saved); the id can't be changed afterwards.
--   * approve / decline sent again return the same answer; the other way round says so.
-- Settings come from app_settings, never literals.
begin;
select plan(13);

create or replace function tests.oslot(n integer) returns timestamptz
language sql stable security definer set search_path = '' as $$
  select ((private.local_today() + 7)::timestamp at time zone private.setting_text('calendar.timeZone'))
         + make_interval(mins => n * private.setting_int('appointment.gridMin'))
$$;
grant execute on function tests.oslot(integer) to authenticated, service_role;
grant usage on schema tests to service_role;   -- rolled back with the rest

select private.setting_int('appointment.minDurationMin') / private.setting_int('appointment.gridMin') as k \gset
select private.setting_int('appointment.minDurationMin') as dur \gset
select private.local_today() + 7 as day \gset

select tests.create_user('mer@test.local') as mer \gset
select tests.create_user('stranger@test.local') as stranger \gset

-- 1. Log entries with an id made on the device.
select tests.act_as(:'mer');
insert into public.courses (name) values ('Operative') returning id as course \gset
insert into public.requirements (course_id, procedure, required_count) values (:'course', 'Filling', 3) returning id as req \gset
select gen_random_uuid() as entry \gset
select lives_ok(format($$insert into public.log_entries (id, requirement_id, performed_on, role) values (%L, %L, current_date, 'main')$$,
  :'entry', :'req'), 'I can log an entry with an id made on my device');
select throws_ok(format($$insert into public.log_entries (id, requirement_id, performed_on, role) values (%L, %L, current_date, 'main')$$,
  :'entry', :'req'), '23505', null, 'sending the same entry again does not log it twice');
select is((select count(*) from public.log_entries where requirement_id = :'req'), 1::bigint, 'one entry');
select throws_ok(format($$update public.log_entries set id = gen_random_uuid() where id = %L$$, :'entry'),
  '42501', null, 'the id cannot be changed afterwards');
select tests.reset_role();

-- 2. Approve and decline, sent twice.
select tests.act_as(:'mer');
select public.add_availability(tests.oslot(0), tests.oslot(2 * :k));
select public.create_patient() as p1 \gset
select public.create_patient() as p2 \gset
select token as t1 from public.create_booking_link(:'p1', 'Filling', :dur, null, null, :'day', :'day', null, null, array[tests.oslot(0)]) \gset
select token as t2 from public.create_booking_link(:'p2', 'Crown', :dur, null, null, :'day', :'day', null, null, array[tests.oslot(:k)]) \gset
select tests.reset_role();
set local role service_role;
select is(array[public.public_request_booking(:'t1', tests.oslot(0)),
                public.public_request_booking(:'t2', tests.oslot(:k))], array['ok', 'ok'], 'both requests are made');
reset role;
select id as a1 from public.appointments where patient_id = :'p1' \gset
select id as a2 from public.appointments where patient_id = :'p2' \gset

select tests.act_as(:'mer');
select token as first_t1 from public.approve_booking_request(:'a1') \gset
select is((select token from public.approve_booking_request(:'a1')), :'first_t1', 'approve sent again gives the same answer');
select is((select starts_at from public.approve_booking_request(:'a1')), tests.oslot(0), 'with the same time');
select throws_ok(format($$select * from public.decline_booking_request(%L)$$, :'a1'),
  '55000', 'this booking request was already approved', 'declining an approved request says so');
select token as first_t2 from public.decline_booking_request(:'a2') \gset
select is((select token from public.decline_booking_request(:'a2')), :'first_t2', 'decline sent again gives the same answer');
select throws_ok(format($$select * from public.approve_booking_request(%L)$$, :'a2'),
  '55000', 'this booking request was already declined', 'approving a declined request says so');
select tests.reset_role();
select is((select status::text from public.appointments where id = :'a1'), 'scheduled', 'the approved one is still scheduled');
select is((select count(*) from public.booking_request_history where appointment_id in (:'a1', :'a2')), 2::bigint,
  'still one history row each');

-- 3. Someone else can't read my decision by sending it.
select tests.act_as(:'stranger');
select throws_ok(format($$select * from public.approve_booking_request(%L)$$, :'a1'),
  '42501', null, 'a stranger gets nothing back');
select tests.reset_role();

select * from finish();
rollback;
