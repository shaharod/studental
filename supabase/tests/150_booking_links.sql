-- Booking links (migration 17, M2-F): who reads links, the public functions, requests that
-- hold the time, approve / decline / lapse, cancelled and replaced links, course review, limits.
-- Settings come from app_settings, never literals.
begin;
select plan(54);

-- A grid slot on a day a week ahead (so booking.minNoticeHours is far behind it).
create or replace function tests.bslot(n integer) returns timestamptz
language sql stable security definer set search_path = '' as $$
  select ((private.local_today() + 7)::timestamp at time zone private.setting_text('calendar.timeZone'))
         + make_interval(mins => n * private.setting_int('appointment.gridMin'))
$$;
grant execute on function tests.bslot(integer) to authenticated, service_role;
grant usage on schema tests to service_role;   -- rolled back with the rest

-- k = grid slots in one window (twice the shortest appointment); dur = its minutes.
select 2 * private.setting_int('appointment.minDurationMin') / private.setting_int('appointment.gridMin') as k \gset
select 2 * private.setting_int('appointment.minDurationMin') as dur \gset
select private.local_today() + 7 as day \gset
select private.setting_int('booking.maxRangeDays') as max_days \gset
select private.setting_int('rateLimit.booking.maxRequests') as max_hits \gset

select tests.create_user('mer@test.local') as mer \gset
select tests.create_user('pat@test.local') as pat \gset
select tests.create_user('stranger@test.local') as stranger \gset
select tests.pair(:'mer', :'pat');

-- Both open for 4 windows' time; Meredith has two patients.
select tests.act_as(:'pat');
select public.add_availability(tests.bslot(0), tests.bslot(4 * :k));
select tests.reset_role();
select tests.act_as(:'mer');
select public.add_availability(tests.bslot(0), tests.bslot(4 * :k));
select public.create_patient() as p1 \gset
select public.create_patient() as p2 \gset

-- 1. Candidates and making a link.
select is((select count(*) from public.booking_window_candidates(:'day', :'day', :'pat') where kind = 'open'),
  1::bigint, 'the time we are both open is one candidate range');
select throws_ok(format('select public.booking_window_candidates(%L, %L, null)', :'day', (:'day'::date + :max_days)),
  '22023', null, 'candidates refuse a range longer than booking.maxRangeDays');
select id as l1, token as t1 from public.create_booking_link(:'p1', 'Filling', :dur, :'pat', null, :'day', :'day',
  '  Clinic 2  ', 'Bring X-rays', array[tests.bslot(0), tests.bslot(:k)]) \gset
select ok(length(:'t1') >= 32, 'the token is long and random');
select is((select count(*) from public.booking_link_windows where link_id = :'l1'), 2::bigint, 'two windows offered');
select is((select array_agg(a) from public.my_booking_addresses() a), array['Clinic 2'], 'the address is saved, trimmed');
select throws_ok(format($$select * from public.create_booking_link(%L, 'Filling', %s, null, null, %L, %L, null, null,
  array[tests.bslot(8 * %s)])$$, :'p1', :dur, :'day', :'day', :k),
  '23514', null, 'a window outside my open slots is refused');
select throws_ok(format($$select * from public.create_booking_link(%L, 'Filling', %s, null, null, %L, %L, null, null,
  array[tests.bslot(0)])$$, :'p1', :dur, :'day', (:'day'::date + :max_days)),
  '22023', null, 'a date range longer than booking.maxRangeDays is refused');
select throws_ok(format($$select * from public.create_booking_link(%L, 'Filling', %s, %L, null, %L, %L, null, null,
  array[tests.bslot(0)])$$, :'p1', :dur, :'stranger', :'day', :'day'),
  '42501', null, 'a link with someone who is not my partner is refused');
select id as l2, token as t2 from public.create_booking_link(:'p2', 'Crown', :dur, null, null, :'day', :'day',
  null, null, array[tests.bslot(0), tests.bslot(:k)]) \gset
select tests.reset_role();

-- 2. Nobody but the owner reads links.
select tests.act_as(:'stranger');
select is(tests.visible_rows('public.booking_links'), 0::bigint, 'a stranger reads no links');
select throws_ok(format($$select * from public.create_booking_link(%L, 'X', %s, null, null, %L, %L, null, null,
  array[tests.bslot(0)])$$, :'p1', :dur, :'day', :'day'), '22023', null, 'a stranger cannot make a link for my patient');
select tests.reset_role();
select tests.act_as(:'pat');
select is(tests.visible_rows('public.booking_links'), 0::bigint, 'my partner reads no links');
select is(tests.visible_rows('public.booking_link_windows'), 0::bigint, 'my partner reads no windows');
select is((select count(*) from public.my_booking_links(:'p1')), 0::bigint, 'my partner gets none of my links');
select tests.reset_role();
select tests.act_as(:'mer');
select is((select count(*) from public.my_booking_links(:'p1')), 1::bigint, 'I see my link');
select is((select status from public.my_booking_links(:'p1')), 'open', 'it is open');
select tests.reset_role();

-- 3. Only the server's admin client calls the public functions.
select tests.act_as_anon();
select throws_ok(format('select public.public_booking_page(%L)', :'t1'), '42501', null, 'anon cannot read the page function');
select throws_ok(format('select public.public_request_booking(%L, now())', :'t1'), '42501', null, 'anon cannot request');
select throws_ok($$select public.public_booking_rate_hit('x')$$, '42501', null, 'anon cannot count tries');
select tests.reset_role();
select tests.act_as(:'mer');
select throws_ok(format('select public.public_booking_page(%L)', :'t1'), '42501', null, 'a user cannot call the page function');
select throws_ok(format('select public.public_request_booking(%L, now())', :'t1'), '42501', null, 'a user cannot request');
select tests.reset_role();

-- 4. The page: windows, never the procedure or the patient.
set local role service_role;
select public.public_booking_page(:'t1') as page \gset
select is(:'page'::jsonb ->> 'state', 'choose', 'an open link shows its windows');
select is(jsonb_array_length(:'page'::jsonb -> 'windows'), 2, 'both windows are free');
select ok(not (:'page'::jsonb ?| array['title', 'patient', 'patientId', 'code']) and :'page' not like '%Filling%',
  'the page holds no procedure and no patient');
select is(public.public_booking_page('not-a-real-token') ->> 'state', 'inactive', 'a wrong code is inactive');

-- 5. Two links offer the same window: only the first request wins, and it holds the time.
select is(public.public_request_booking(:'t1', tests.bslot(0)), 'ok', 'the first request wins');
select is(public.public_request_booking(:'t2', tests.bslot(0)), 'taken', 'the same window on another link is taken');
select is(jsonb_array_length(public.public_booking_page(:'t2') -> 'windows'), 1, 'it disappears from the other link');
select is(public.public_booking_page(:'t1') ->> 'state', 'waiting', 'the patient sees Waiting');
select is(public.public_request_booking(:'t1', tests.bslot(:k)), 'inactive', 'a link takes one request only');
select is(public.public_request_booking(:'t2', tests.bslot(9 * :k)), 'taken', 'a window the link never offered is refused');
reset role;
select id as a1 from public.appointments where booking_link_id = :'l1' \gset
select is((select count(*) from public.appointment_participants where appointment_id = :'a1' and is_active), 2::bigint,
  'the request holds the time for me and my partner');
select tests.act_as(:'mer');
select throws_ok(format($$select public.create_appointment('patient', %L, %L, 'main', %L, null, 'X')$$,
  tests.bslot(0), tests.bslot(:k), :'p2'), '23P01', null, 'nobody books over a waiting request');
select is((select count(*) from public.my_booking_requests()), 1::bigint, 'I have one request to approve');
select tests.reset_role();
select tests.act_as(:'pat');
select is((select count(*) from public.my_booking_requests()), 0::bigint, 'only the main approves');
select throws_ok(format('select * from public.approve_booking_request(%L)', :'a1'), '42501', null, 'my partner cannot approve');
select tests.reset_role();

-- 6. Decline: the time is free again and the same link works again.
select tests.act_as(:'mer');
select is((select patient_id from public.decline_booking_request(:'a1')), :'p1'::uuid, 'decline hands back the patient');
select is((select status from public.my_booking_links(:'p1')), 'open', 'the link is open again');
select tests.reset_role();
select is((select count(*) from public.appointments where booking_link_id = :'l1'), 0::bigint, 'the waiting appointment is gone');

-- 7. Approve: a normal appointment; the patient sees Confirmed.
set local role service_role;
select is(public.public_request_booking(:'t1', tests.bslot(0)), 'ok', 'after a decline the patient can pick again');
reset role;
select id as a1 from public.appointments where booking_link_id = :'l1' \gset
select tests.act_as(:'mer');
select is((select token from public.approve_booking_request(:'a1')), :'t1', 'approve hands back the token');
select is((select status from public.my_booking_links(:'p1')), 'booked', 'the link is booked');
select tests.reset_role();
set local role service_role;
select is(public.public_booking_page(:'t1') ->> 'state', 'confirmed', 'the patient sees Confirmed');
reset role;

-- 8. Cancelled and replaced links book nothing; cancelling the booked appointment cancels its link.
select tests.act_as(:'mer');
select public.cancel_booking_link(:'l2');
select id as l3, token as t3 from public.create_booking_link(:'p2', 'Crown', :dur, null, null, :'day', :'day',
  null, null, array[tests.bslot(2 * :k)]) \gset
select id as l4, token as t4 from public.create_booking_link(:'p2', 'Crown', :dur, null, null, :'day', :'day',
  null, null, array[tests.bslot(2 * :k)]) \gset
select public.cancel_appointment(:'a1');
select is((select status from public.my_booking_links(:'p1')), 'cancelled', 'a cancelled appointment cancels its link');
select tests.reset_role();
set local role service_role;
select is(public.public_request_booking(:'t2', tests.bslot(:k)), 'inactive', 'a cancelled link books nothing');
select is(public.public_request_booking(:'t3', tests.bslot(2 * :k)), 'inactive', 'a replaced link books nothing');
select is(public.public_booking_page(:'t3') ->> 'state', 'inactive', 'a replaced link shows inactive');

-- 9. Lapse: a waiting request whose time has passed.
select is(public.public_request_booking(:'t4', tests.bslot(2 * :k)), 'ok', 'a request on the new link');
reset role;
select id as a4 from public.appointments where booking_link_id = :'l4' \gset
update public.appointments
set starts_at = starts_at - interval '14 days', ends_at = ends_at - interval '14 days' where id = :'a4';
select tests.act_as(:'mer');
select is((select count(*) from public.my_booking_requests()), 0::bigint, 'a lapsed request is left out');
select is((select status from public.my_booking_links(:'p2') where id = :'l4'), 'expired', 'its link shows expired');
select throws_ok(format('select * from public.approve_booking_request(%L)', :'a4'), '55000', null, 'a lapsed request cannot be approved');
select is((select count(*) from public.my_appointments_to_review() where appointment_id = :'a4'), 0::bigint,
  'a waiting appointment never counts in course review');
select tests.reset_role();
set local role service_role;
select is(public.public_booking_page(:'t4') ->> 'state', 'inactive', 'the patient sees a lapsed request as inactive');

-- 10. Limits on repeated tries.
select is((select count(*) from generate_series(1, :max_hits) where public.public_booking_rate_hit('ip-1')),
  :max_hits::bigint, 'tries up to rateLimit.booking.maxRequests are allowed');
select is(public.public_booking_rate_hit('ip-1'), false, 'one more is refused');
reset role;

select * from finish();
rollback;
