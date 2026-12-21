-- The Inbox (migration 25, M2-H): a request makes an unread booking message; read / unread;
-- the counts (and the push badge) = unread in the inbox; Archive / Delete; a waiting request
-- can't be archived or deleted and never goes to the archive by itself; old messages go to the
-- archive after inbox.keepDays; answering doesn't archive; only my own messages.
-- Settings come from app_settings, never literals.
begin;
select plan(31);

create or replace function tests.islot(n integer) returns timestamptz
language sql stable security definer set search_path = '' as $$
  select ((private.local_today() + 7)::timestamp at time zone private.setting_text('calendar.timeZone'))
         + make_interval(mins => n * private.setting_int('appointment.gridMin'))
$$;
grant execute on function tests.islot(integer) to authenticated, service_role;
grant usage on schema tests to service_role;   -- rolled back with the rest

select private.setting_int('appointment.minDurationMin') / private.setting_int('appointment.gridMin') as k \gset
select private.setting_int('appointment.minDurationMin') as dur \gset
select private.setting_int('inbox.keepDays') as keep \gset
select private.local_today() + 7 as day \gset

select tests.create_user('mer@test.local') as mer \gset
select tests.create_user('pat@test.local') as pat \gset

-- Meredith is open for 3 windows; one patient and one link each.
select tests.pair(:'mer', :'pat');
select tests.act_as(:'mer');
select public.add_availability(tests.islot(0), tests.islot(3 * :k));
select public.create_patient() as p1 \gset
select public.create_patient() as p2 \gset
select public.create_patient() as p3 \gset
select token as t1 from public.create_booking_link(:'p1', 'Filling', :dur, null, null, :'day', :'day', null, null, array[tests.islot(0)]) \gset
select token as t2 from public.create_booking_link(:'p2', 'Crown', :dur, null, null, :'day', :'day', null, null, array[tests.islot(:k)]) \gset
select token as t3 from public.create_booking_link(:'p3', 'Exam', :dur, null, null, :'day', :'day', null, null, array[tests.islot(2 * :k)]) \gset
select tests.reset_role();

set local role service_role;
select 1 as requested from (select public.public_request_booking(:'t1', tests.islot(0))) x;
select 1 as requested from (select public.public_request_booking(:'t2', tests.islot(:k))) x;
select 1 as requested from (select public.public_request_booking(:'t3', tests.islot(2 * :k))) x;
reset role;
select id as a1 from public.appointments where patient_id = :'p1' \gset
select id as a2 from public.appointments where patient_id = :'p2' \gset
select id as a3 from public.appointments where patient_id = :'p3' \gset
select id as m1 from public.booking_request_history where appointment_id = :'a1' \gset
select id as m2 from public.booking_request_history where appointment_id = :'a2' \gset
select id as m3 from public.booking_request_history where appointment_id = :'a3' \gset

-- 1. A request makes an unread, waiting message.
select is((select count(*) from public.booking_request_history where owner_user_id = :'mer' and outcome is null), 3::bigint,
  'each request made one undecided message');
select tests.act_as(:'mer');
select is((select bookings from public.inbox_counts()), 3, 'three unread in Bookings');
select is((select schedule from public.inbox_counts()), 0, 'none in Schedule');
select ok((select waiting and not read and not archived from public.my_inbox_bookings() where id = :'m1'),
  'the message is waiting, unread, in the inbox');
select is((select token from public.my_inbox_bookings() where id = :'m1'), :'t1', 'a waiting message carries what Approve needs');
select tests.reset_role();
select is(private.inbox_count(:'mer'), 3, 'the push badge is the same count');
select tests.act_as(:'mer');

-- 2. Read / unread.
select public.mark_message_read('bookings', :'m1', true);
select is((select bookings from public.inbox_counts()), 2, 'reading one lowers the count');
select ok((select read from public.my_inbox_bookings() where id = :'m1'), 'it is read');
select public.mark_message_read('bookings', :'m1', false);
select is((select bookings from public.inbox_counts()), 3, 'Mark as Unread counts it again');
select throws_ok(format($$select public.mark_message_read('mail', %L, true)$$, :'m1'), '22023', null, 'only the two tabs');

-- 3. A waiting request can't be archived or deleted.
select throws_ok(format($$select public.archive_message('bookings', %L)$$, :'m1'), '55000', null, 'a waiting request cannot be archived');
select throws_ok(format($$select public.delete_message('bookings', %L)$$, :'m1'), '55000', null, 'a waiting request cannot be deleted');

-- 4. Decline, then delete (the screen's "Decline it?").
select * from public.decline_booking_request(:'a1');
select is((select outcome from public.my_inbox_bookings() where id = :'m1'), 'declined', 'Decline fills in the message');
select ok(not (select waiting from public.my_inbox_bookings() where id = :'m1'), 'no longer waiting');
select ok((select read from public.my_inbox_bookings() where id = :'m1'), 'deciding marks the message read (also when decided on the calendar)');
select ok(not (select archived from public.my_inbox_bookings() where id = :'m1'), 'answering does not archive it');
select lives_ok(format($$select public.delete_message('bookings', %L)$$, :'m1'), 'now it can be deleted');
select is((select count(*) from public.my_inbox_bookings() where id = :'m1'), 0::bigint, 'a deleted message is gone from my list');
select is((select bookings from public.inbox_counts()), 2, 'and from the count');
-- A resent decline (O2 offline queue) still gets the same answer after the delete.
select lives_ok(format($$select * from public.decline_booking_request(%L)$$, :'a1'), 'a resent decline still works after Delete');

-- 5. Archive by hand.
select * from public.approve_booking_request(:'a2');
select public.archive_message('bookings', :'m2');
select ok((select archived from public.my_inbox_bookings() where id = :'m2'), 'Archive moves it to the archive');
select is((select bookings from public.inbox_counts()), 1, 'an archived message no longer counts');
select tests.reset_role();

-- 6. After inbox.keepDays: a decided message goes to the archive by itself; a waiting one stays.
update public.booking_request_history set created_at = now() - make_interval(days => :keep + 1) where id = :'m3';
select tests.act_as(:'mer');
select ok(not (select archived from public.my_inbox_bookings() where id = :'m3'), 'an old waiting request stays in the inbox');
select is((select bookings from public.inbox_counts()), 1, 'and still counts (unread)');
select tests.reset_role();
update public.booking_request_history set created_at = now() - make_interval(days => :keep + 2),
  decided_at = now() - make_interval(days => :keep + 1), outcome = 'approved' where id = :'m2';
update public.booking_request_history set archived_at = null where id = :'m2';
select tests.act_as(:'mer');
select ok((select archived from public.my_inbox_bookings() where id = :'m2'), 'a message older than inbox.keepDays is in the archive by itself');
select tests.reset_role();

-- 7. Schedule: answering keeps it in the inbox; reading clears the count.
select tests.act_as(:'pat');
select public.add_availability(tests.islot(10 * :k), tests.islot(11 * :k));
select tests.reset_role();
select id as n1 from public.schedule_notices where recipient_id = :'mer' \gset
select tests.act_as(:'mer');
select is((select schedule from public.inbox_counts()), 1, 'a partner notice counts in Schedule');
select public.dismiss_notice(:'n1', 'ok');
select ok((select not archived from public.my_inbox_notices() where id = :'n1'), 'an answered notice stays in the inbox');
select public.mark_message_read('schedule', :'n1', true);
select is((select schedule from public.inbox_counts()), 0, 'reading it clears the Schedule count');
select tests.reset_role();

-- 8. Only my own messages.
select tests.act_as(:'pat');
select throws_ok(format($$select public.mark_message_read('bookings', %L, true)$$, :'m3'), '42501', null, 'my partner cannot touch my messages');
select is((select count(*) from public.my_inbox_bookings()), 0::bigint, 'my partner sees none of my booking messages');
select tests.reset_role();
select tests.act_as_anon();
select throws_ok('select * from public.inbox_counts()', '42501', null, 'anon cannot read the counts');
select tests.reset_role();

select * from finish();
rollback;
