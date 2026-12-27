-- Push notifications (migration 22, N1): device subscriptions (own only, moving between people,
-- device limit), the queue (booking requests + schedule notices, only for people with a device on),
-- push_take (badge, skip, claim), push_done (sent / failed / dead devices), who may call what,
-- and that nothing handed to the sender holds a procedure or a patient.
-- Settings come from app_settings, never literals.
begin;
select plan(32);

create or replace function tests.pslot(n integer) returns timestamptz
language sql stable security definer set search_path = '' as $$
  select ((private.local_today() + 7)::timestamp at time zone private.setting_text('calendar.timeZone'))
         + make_interval(mins => n * private.setting_int('appointment.gridMin'))
$$;
create or replace function tests.queued(p_user uuid) returns bigint
language sql stable security definer set search_path = '' as $$
  select count(*) from private.push_queue where user_id = p_user and sent_at is null
$$;
create or replace function tests.subs(p_user uuid) returns bigint
language sql stable security definer set search_path = '' as $$
  select count(*) from public.push_subscriptions where user_id = p_user
$$;
grant execute on function tests.pslot(integer), tests.queued(uuid), tests.subs(uuid) to authenticated, service_role;
grant usage on schema tests to service_role;

select 2 * private.setting_int('appointment.minDurationMin') / private.setting_int('appointment.gridMin') as k \gset
select 2 * private.setting_int('appointment.minDurationMin') as dur \gset
select private.local_today() + 7 as day \gset
select private.setting_int('push.maxDevicesPerUser') as maxdev \gset
select private.setting_int('push.maxTries') as maxtries \gset

select tests.create_user('mer@test.local') as mer \gset
select tests.create_user('bo@test.local') as bo \gset
select tests.create_user('cy@test.local') as cy \gset
select tests.pair(:'mer', :'bo');
select tests.pair(:'mer', :'cy');

-- 1. Turning it on and off.
select tests.act_as(:'mer');
select public.save_push_subscription('https://fcm.googleapis.com/fcm/send/mer-1', 'k1', 'a1');
select is(public.has_push_subscription('https://fcm.googleapis.com/fcm/send/mer-1'), true, 'my device is on');
select public.save_push_subscription('https://fcm.googleapis.com/fcm/send/mer-1', 'k1b', 'a1b');
select tests.reset_role();
select is(tests.subs(:'mer'), 1::bigint, 'the same device again is still one row');
select is((select p256dh from public.push_subscriptions where endpoint = 'https://fcm.googleapis.com/fcm/send/mer-1'), 'k1b',
  'its keys are refreshed');

select tests.act_as(:'bo');
select is(public.has_push_subscription('https://fcm.googleapis.com/fcm/send/mer-1'), false, 'someone else''s device is not on for me');
select is((select count(*) from public.push_subscriptions), 0::bigint, 'I cannot read anyone else''s devices');
select public.delete_push_subscription('https://fcm.googleapis.com/fcm/send/mer-1');
select tests.reset_role();
select is(tests.subs(:'mer'), 1::bigint, 'I cannot turn off someone else''s device');

select tests.act_as(:'mer');
select throws_ok($$select public.save_push_subscription('http://fcm.googleapis.com/x', 'k', 'a')$$, '22023', null,
  'only https push addresses');
select throws_ok($$select public.save_push_subscription('https://push.example/x', 'k', 'a')$$, '22023', null,
  'only addresses at a real push service (L6)');
select throws_ok($$insert into public.push_subscriptions (user_id, endpoint, p256dh, auth)
  values (auth.uid(), 'https://fcm.googleapis.com/fcm/send/y', 'k', 'a')$$, '42501', null, 'no direct writes');
select tests.reset_role();

-- Another person logs in on the same device: the endpoint moves to them.
select tests.act_as(:'cy');
select public.save_push_subscription('https://fcm.googleapis.com/fcm/send/mer-1', 'k1c', 'a1c');
select tests.reset_role();
select is(array[tests.subs(:'mer'), tests.subs(:'cy')], array[0::bigint, 1::bigint], 'the device moved to Cy');
select tests.act_as(:'cy');
select public.delete_push_subscription('https://fcm.googleapis.com/fcm/send/mer-1');
select tests.reset_role();
select is(tests.subs(:'cy'), 0::bigint, 'Cy turned it off');

-- Device limit: the least recently seen goes.
select tests.act_as(:'mer');
select public.save_push_subscription('https://fcm.googleapis.com/fcm/send/mer-' || i, 'k', 'a') from generate_series(1, :maxdev + 1) i;
select tests.reset_role();
select is(tests.subs(:'mer'), :maxdev::bigint, 'at most push.maxDevicesPerUser devices');

-- Renewal replaces the old address.
select tests.act_as(:'mer');
select public.renew_push_subscription('https://fcm.googleapis.com/fcm/send/mer-2', 'https://fcm.googleapis.com/fcm/send/mer-new', 'k', 'a');
select is(public.has_push_subscription('https://fcm.googleapis.com/fcm/send/mer-2'), false, 'renewal drops the old address');
select is(public.has_push_subscription('https://fcm.googleapis.com/fcm/send/mer-new'), true, 'and saves the new one');
select tests.reset_role();

-- 2. The queue: a schedule notice for Bo (no device) is not queued; for Meredith (devices) it is.
select tests.act_as(:'bo');
select public.add_availability(tests.pslot(0), tests.pslot(4 * :k), array[:'mer']::uuid[]);
select tests.reset_role();
select tests.act_as(:'mer');
select public.add_availability(tests.pslot(0), tests.pslot(4 * :k), array[:'bo']::uuid[]);
select tests.reset_role();
select is(tests.queued(:'mer'), 1::bigint, 'Bo''s shared slot queues one notification for Meredith');
select is(tests.queued(:'bo'), 0::bigint, 'Bo has no device on: nothing queued for him');

-- A booking request queues one for the link's owner.
select tests.act_as(:'mer');
select public.create_patient() as p1 \gset
select token as t1 from public.create_booking_link(:'p1', 'Secret Procedure', :dur, null, null, :'day', :'day',
  null, null, array[tests.pslot(0)]) \gset
select tests.reset_role();
set local role service_role;
select is(public.public_request_booking(:'t1', tests.pslot(0)), 'ok', 'a patient requests a time');
reset role;
select is(tests.queued(:'mer'), 2::bigint, 'the request queues one notification for Meredith');

-- 3. Only the server's admin client may take or report.
select tests.act_as(:'mer');
select throws_ok('select * from public.push_take(10)', '42501', null, 'a user cannot take the queue');
select throws_ok('select public.push_done(null, null, null)', '42501', null, 'a user cannot report sends');
select tests.reset_role();
select tests.act_as_anon();
select throws_ok($$select public.save_push_subscription('https://fcm.googleapis.com/fcm/send/z', 'k', 'a')$$, '42501', null,
  'a visitor cannot save a device');
select tests.reset_role();

set local role service_role;
create temp table took on commit drop as select * from public.push_take(10);
reset role;
select is((select count(*) from took), 2::bigint, 'both are taken');
select is((select distinct badge from took), 2, 'the badge = Meredith''s Inbox count (one request + one notice)');
select is((select jsonb_array_length(devices) from took limit 1), :maxdev, 'with every device of Meredith''s');
select is((select starts_at from took where kind = 'booking_request'), tests.pslot(0), 'the request''s time');
select is((select actor_name from took where kind = 'schedule_notice'),
  (select first_name from public.profiles where user_id = :'bo'), 'the notice names the partner');
select ok((select bool_and(row_to_json(t)::text not like '%Secret Procedure%' and row_to_json(t)::text not like '%' || :'p1' || '%') from took t),
  'nothing handed to the sender holds the procedure or the patient');

set local role service_role;
select is((select count(*) from public.push_take(10)), 0::bigint, 'taken rows are not taken twice at once');
reset role;

-- 4. Reporting: sent goes away, a failure counts a try, dead devices are removed.
set local role service_role;
select public.push_done(
  array[(select queue_id from took where kind = 'booking_request')],
  array[(select queue_id from took where kind = 'schedule_notice')],
  array['https://fcm.googleapis.com/fcm/send/mer-new']);
reset role;
select is((select array[count(*) filter (where kind = 'booking_request'), sum(tries) filter (where kind = 'schedule_notice')]
           from private.push_queue where user_id = :'mer'), array[0::bigint, 1::bigint],
  'the sent one is gone; the failed one waits with one try');
select is(tests.subs(:'mer'), (:maxdev - 1)::bigint, 'a device the push service says is gone is removed');

-- A notice that was answered meanwhile is skipped; after push.maxTries failures a row is dropped.
update public.schedule_notices set outcome = 'ok', answered_at = now() where recipient_id = :'mer';
set local role service_role;
select is((select skip from public.push_take(10) where kind = 'schedule_notice'), true,
  'an answered notice is skipped');
reset role;
update private.push_queue set tries = :maxtries, claimed_at = null where user_id = :'mer';
set local role service_role;
select is((select count(*) from public.push_take(10)), 0::bigint, 'given up after push.maxTries');
reset role;

select * from finish();
rollback;
