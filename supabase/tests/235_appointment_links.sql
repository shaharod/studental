-- The patient's appointment page (migration 46): links of directly booked appointments, and what
-- a confirmed page shows. Settings come from app_settings, never literals.
begin;
select plan(30);

create or replace function tests.bslot(n integer) returns timestamptz
language sql stable security definer set search_path = '' as $$
  select ((private.local_today() + 7)::timestamp at time zone private.setting_text('calendar.timeZone'))
         + make_interval(mins => n * private.setting_int('appointment.gridMin'))
$$;
grant execute on function tests.bslot(integer) to authenticated, service_role;
grant usage on schema tests to service_role;   -- rolled back with the rest

select 2 * private.setting_int('appointment.minDurationMin') / private.setting_int('appointment.gridMin') as k \gset
select 2 * private.setting_int('appointment.minDurationMin') as dur \gset
select private.local_today() + 7 as day \gset
select private.setting_int('booking.noteMaxLength') as note_max \gset

select tests.create_user('mer@test.local') as mer \gset
select tests.create_user('cris@test.local') as cris \gset
select tests.create_user('stranger@test.local') as stranger \gset
select tests.pair(:'mer', :'cris');
select tests.act_as(:'cris');
select public.add_availability(tests.bslot(0), tests.bslot(8 * :k));
select tests.reset_role();

select tests.act_as(:'mer');
select public.add_availability(tests.bslot(0), tests.bslot(8 * :k));
select public.create_patient() as p1 \gset
select code as code1 from public.patients where id = :'p1' \gset
-- An open link of the same patient, which a direct one must leave alone.
select id as open_id, token as open_t from public.create_booking_link(:'p1', 'Crown', :dur, null, null, :'day', :'day',
  null, null, array[tests.bslot(4 * :k)]) \gset
select public.create_appointment('patient', tests.bslot(0), tests.bslot(:k), 'main', :'p1', :'cris', 'Filling') as a1 \gset

-- 1. The link is made once, for me only.
select tests.reset_role();
select is((select count(*) from generate_series(1, 500) where private.new_booking_token() ~ '[^A-Za-z0-9]$'), 0::bigint,
  'a token never ends in a sign that a chat app may cut off');
select tests.act_as(:'mer');
select token as t1 from public.appointment_link(:'a1') \gset
select ok(length(:'t1') >= 32, 'the token is long and random');
select is((select token from public.appointment_link(:'a1')), :'t1', 'asked again: the same link');
select is((select count(*) from public.booking_links where direct), 1::bigint, 'one direct link was made');
select is((select status from public.booking_links where id = :'open_id'), 'open', 'the patient''s open link still works');
select is((select array_agg(id) from public.my_booking_links(:'p1')), array[:'open_id'::uuid], 'the Booking Links list leaves it out');
select tests.reset_role();
select tests.act_as(:'cris');
select throws_ok(format('select * from public.appointment_link(%L)', :'a1'), '42501', null, 'the assistant cannot get it');
select throws_ok(format('select public.set_appointment_link_details(%L, null, null)', :'a1'), '42501', null, 'nor change its details');
select tests.reset_role();
select tests.act_as(:'stranger');
select throws_ok(format('select * from public.appointment_link(%L)', :'a1'), '42501', null, 'a stranger cannot get it');
select tests.reset_role();
select tests.act_as_anon();
select throws_ok(format('select * from public.appointment_link(%L)', :'a1'), '42501', null, 'anon cannot call it');
select tests.reset_role();

-- 2. Address and note.
select tests.act_as(:'mer');
select lives_ok(format('select public.set_appointment_link_details(%L, %L, %L)', :'a1', '  Clinic 2 ', 'Bring X-rays'), 'details are saved');
select is((select address || '|' || note from public.appointment_link(:'a1')), 'Clinic 2|Bring X-rays', 'and read back, trimmed');
select is((select array_agg(a) from public.my_booking_addresses() a), array['Clinic 2'], 'the address is suggested next time');
select throws_ok(format('select public.set_appointment_link_details(%L, null, %L)', :'a1', 'see www.example.com'), '22023', null, 'no web addresses');
select throws_ok(format('select public.set_appointment_link_details(%L, null, %L)', :'a1', repeat('x', :note_max + 1)), '22023', null, 'not too long');
select tests.reset_role();

-- 3. What the patient sees.
set local role service_role;
select public.public_booking_page(:'t1') as page \gset
select public.public_booking_page(:'open_t') as open_page \gset
reset role;
select is(:'page'::jsonb ->> 'state', 'confirmed', 'the page is confirmed');
select is(:'page'::jsonb ->> 'procedure', 'Filling', 'with the procedure');
select is(:'page'::jsonb ->> 'patientCode', :'code1', 'and the patient code');
select is(:'page'::jsonb ->> 'address', 'Clinic 2', 'and the address');
select ok(not (:'open_page'::jsonb ?| array['procedure', 'patientCode']), 'choosing a time shows neither');

-- 4. Waiting shows neither; approved shows both.
set local role service_role;
select is(public.public_request_booking(:'open_t', tests.bslot(4 * :k)), 'ok', 'the patient asks for a time');
select ok(not (public.public_booking_page(:'open_t') ?| array['procedure', 'patientCode']), 'waiting shows neither');
reset role;
select id as a2 from public.appointments where booking_link_id = :'open_id' \gset
select tests.act_as(:'mer');
select throws_ok(format('select * from public.appointment_link(%L)', :'a2'), '55000', null, 'a waiting request has no message yet');
select public.approve_booking_request(:'a2');
select is((select token from public.appointment_link(:'a2')), :'open_t', 'once approved: the link the patient already has');

-- 5. The page follows the appointment.
select public.rename_appointment(:'a1', 'Checkup');
select public.move_appointment(:'a1', tests.bslot(:k), tests.bslot(3 * :k));
select tests.reset_role();
set local role service_role;
select is(public.public_booking_page(:'t1') ->> 'procedure', 'Checkup', 'renamed');
select is((public.public_booking_page(:'t1') #>> '{appointment,start}')::timestamptz, tests.bslot(:k), 'moved');
select is((public.public_booking_page(:'t1') ->> 'durationMin')::integer, 2 * :dur, 'and longer');
reset role;
select tests.act_as(:'mer');
select public.cancel_appointment(:'a1');
select throws_ok(format('select * from public.appointment_link(%L)', :'a1'), '55000', null, 'a cancelled appointment has no message');
select tests.reset_role();
set local role service_role;
select is(public.public_booking_page(:'t1') ->> 'state', 'inactive', 'the patient sees the cancelled one as inactive');
select ok(not (public.public_booking_page(:'t1') ?| array['procedure', 'patientCode']), 'without the procedure or code');
reset role;

select * from finish();
rollback;
