-- Booking messages (migration 19, M2-F2; since migration 25 M2-H, read through my_inbox_bookings):
-- a request makes one row, approve / decline / calendar-cancel / lapse fill it in; lapsed requests
-- are settled once; rows archived longer than inbox.archiveKeepDays go; nobody else reads them;
-- deleting or merging a patient; who may call the function.
-- Settings come from app_settings, never literals.
begin;
select plan(25);

-- A grid slot on a day a week ahead (so booking.minNoticeHours is far behind it).
create or replace function tests.pslot(n integer) returns timestamptz
language sql stable security definer set search_path = '' as $$
  select ((private.local_today() + 7)::timestamp at time zone private.setting_text('calendar.timeZone'))
         + make_interval(mins => n * private.setting_int('appointment.gridMin'))
$$;
grant execute on function tests.pslot(integer) to authenticated, service_role;
grant usage on schema tests to service_role;   -- rolled back with the rest

-- k = grid slots in one window; dur = its minutes; keep = inbox.archiveKeepDays.
select private.setting_int('appointment.minDurationMin') / private.setting_int('appointment.gridMin') as k \gset
select private.setting_int('appointment.minDurationMin') as dur \gset
select private.setting_int('inbox.archiveKeepDays') as keep \gset
select private.local_today() + 7 as day \gset

select tests.create_user('mer@test.local') as mer \gset
select tests.create_user('pat@test.local') as pat \gset
select tests.create_user('stranger@test.local') as stranger \gset
select tests.pair(:'mer', :'pat');

-- Meredith is open for 5 windows; one patient and one link per case.
select tests.act_as(:'mer');
select public.add_availability(tests.pslot(0), tests.pslot(5 * :k));
select public.create_patient() as p1 \gset
select public.create_patient() as p2 \gset
select public.create_patient() as p3 \gset
select public.create_patient() as p4 \gset
select public.create_patient() as p5 \gset
select token as t1 from public.create_booking_link(:'p1', 'Filling', :dur, null, null, :'day', :'day', null, null, array[tests.pslot(0)]) \gset
select token as t2 from public.create_booking_link(:'p2', 'Crown', :dur, null, null, :'day', :'day', null, null, array[tests.pslot(:k)]) \gset
select token as t3 from public.create_booking_link(:'p3', 'Scaling', :dur, null, null, :'day', :'day', null, null, array[tests.pslot(2 * :k)]) \gset
select token as t4 from public.create_booking_link(:'p4', 'Exam', :dur, null, null, :'day', :'day', null, null, array[tests.pslot(3 * :k)]) \gset
select token as t5 from public.create_booking_link(:'p5', 'Old', :dur, null, null, :'day', :'day', null, null, array[tests.pslot(4 * :k)]) \gset
select tests.reset_role();

-- Each patient requests their window.
set local role service_role;
select is(array[public.public_request_booking(:'t1', tests.pslot(0)),
                public.public_request_booking(:'t2', tests.pslot(:k)),
                public.public_request_booking(:'t3', tests.pslot(2 * :k)),
                public.public_request_booking(:'t4', tests.pslot(3 * :k)),
                public.public_request_booking(:'t5', tests.pslot(4 * :k))],
  array['ok', 'ok', 'ok', 'ok', 'ok'], 'all five requests are made');
reset role;
select id as a1 from public.appointments where patient_id = :'p1' \gset
select id as a2 from public.appointments where patient_id = :'p2' \gset
select id as a3 from public.appointments where patient_id = :'p3' \gset
select id as a4 from public.appointments where patient_id = :'p4' \gset
select id as a5 from public.appointments where patient_id = :'p5' \gset

-- Lapse: a4 ended a day ago; a5 ended longer ago than inbox.archiveKeepDays.
update public.appointments set starts_at = starts_at - interval '8 days', ends_at = ends_at - interval '8 days'
where id = :'a4';
update public.appointments set starts_at = starts_at - make_interval(days => 9 + :keep),
                               ends_at = ends_at - make_interval(days => 9 + :keep)
where id = :'a5';

-- 1. Approve, decline, cancel on the calendar.
select tests.act_as(:'mer');
select * from public.approve_booking_request(:'a1');
select * from public.decline_booking_request(:'a2');
select public.cancel_appointment(:'a3');
select tests.reset_role();
select is((select outcome from public.booking_request_history where appointment_id = :'a1'), 'approved', 'approve leaves an approved row');
select is((select outcome from public.booking_request_history where appointment_id = :'a2'), 'declined', 'decline leaves a declined row');
select is((select outcome from public.booking_request_history where appointment_id = :'a3'), 'declined',
  'a waiting request cancelled on the calendar counts as declined');
select is((select count(*) from public.booking_request_history where appointment_id in (:'a1', :'a2', :'a3')), 3::bigint,
  'one row each');
select is((select outcome from public.booking_request_history where appointment_id = :'a4'), null,
  'a lapsed request is still undecided before anyone reads');
select is((select title from public.booking_request_history where appointment_id = :'a2'), 'Crown',
  'the row keeps the procedure after the appointment is gone');

-- 2. Reading settles the lapsed requests, once.
select tests.act_as(:'mer');
select is((select count(*) from public.my_inbox_bookings()), 5::bigint, 'I see all five requests');
select is((select count(*) from public.my_inbox_bookings()), 5::bigint, 'still five on a second read');
select is((select outcome from public.my_inbox_bookings() where patient_id = :'p4'), 'expired', 'the lapsed one is expired');
select is((select decided_at from public.my_inbox_bookings() where patient_id = :'p4'),
  (select ends_at from public.appointments where id = :'a4'), 'an expired request is decided at its end');
select is((select outcome from public.my_inbox_bookings() where patient_id = :'p5'), 'expired',
  'a request that lapsed long ago is expired too (it arrived just now, so it is still in the inbox)');
select is((select count(*) from public.my_inbox_bookings() where waiting), 0::bigint, 'none is waiting any more');
select is((select patient_code from public.my_inbox_bookings() where patient_id = :'p1'),
  (select code from public.patients where id = :'p1'), 'rows carry the patient code');
select tests.reset_role();
select is((select count(*) from public.booking_request_history where appointment_id = :'a4'), 1::bigint,
  'the lapsed request is recorded once');
select is((select status::text from public.appointments where id = :'a4'), 'requested', 'the lapsed appointment is left as it is');

-- 3. Rows archived longer than inbox.archiveKeepDays ago vanish on the next read.
update public.booking_request_history set archived_at = now() - make_interval(days => :keep + 1) where appointment_id = :'a1';
select tests.act_as(:'pat');
select public.my_inbox_bookings();   -- anyone's read cleans up
select tests.reset_role();
select is((select count(*) from public.booking_request_history where appointment_id = :'a1'), 0::bigint,
  'a row archived longer than inbox.archiveKeepDays ago is removed');

-- 4. Nobody else reads my rows; nobody writes directly.
select tests.act_as(:'pat');
select is((select count(*) from public.my_inbox_bookings()), 0::bigint, 'my partner gets none of my past requests');
select is(tests.visible_rows('public.booking_request_history'), 0::bigint, 'my partner reads no rows in the table');
select tests.reset_role();
select tests.act_as(:'stranger');
select is((select count(*) from public.my_inbox_bookings()), 0::bigint, 'a stranger gets none');
select is(tests.visible_rows('public.booking_request_history'), 0::bigint, 'a stranger reads no rows in the table');
select tests.reset_role();
select tests.act_as(:'mer');
select throws_ok(format($$delete from public.booking_request_history where appointment_id = %L$$, :'a2'),
  '42501', null, 'I cannot change the table directly');
select tests.reset_role();

-- 5. Deleting a patient removes their past requests; merging moves them.
select tests.act_as(:'mer');
select public.delete_my_patient(:'p2');
select public.merge_my_patients(:'p4', :'p3');
select tests.reset_role();
select is((select count(*) from public.booking_request_history where patient_id = :'p2'), 0::bigint,
  'deleting the patient removes their past requests');
select is((select count(*) from public.booking_request_history where patient_id = :'p4'), 2::bigint,
  'merging moves the past requests to the kept patient');

-- 6. Visitors cannot call it.
select tests.act_as_anon();
select throws_ok('select public.my_inbox_bookings()', '42501', null, 'anon cannot read past requests');
select tests.reset_role();

select * from finish();
rollback;
