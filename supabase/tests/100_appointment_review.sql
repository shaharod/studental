-- Past appointments wait for review (stage D2): count one towards a requirement, or skip it.
begin;
select plan(16);

create or replace function tests.slot(n integer) returns timestamptz
language sql stable security definer set search_path = '' as $$
  select (timestamp '2030-01-06 00:00' at time zone private.setting_text('calendar.timeZone'))
         + make_interval(mins => n * private.setting_int('appointment.gridMin'))
$$;
grant execute on function tests.slot(integer) to authenticated;
select private.setting_int('appointment.minDurationMin') / private.setting_int('appointment.gridMin') as d \gset
select private.setting_text('calendar.timeZone') as tz \gset

-- Alice (main) and Bob (assistant) are partners; Carol is an outsider.
select tests.create_user('alice@test.local') as alice \gset
select tests.create_user('bob@test.local') as bob \gset
select tests.create_user('carol@test.local') as carol \gset
select workspace_id as ws from public.workspace_members where user_id = :'alice' \gset
delete from public.workspace_members where user_id = :'bob';
insert into public.workspace_members (workspace_id, user_id, status) values (:'ws', :'bob', 'active');

select tests.act_as(:'bob');
select public.add_availability(tests.slot(0), tests.slot(40));
select tests.act_as(:'alice');
select public.add_availability(tests.slot(0), tests.slot(40));
select public.create_appointment('patient', tests.slot(0), tests.slot(:d), 'main', null, true, 'Filling') as a1 \gset
select public.create_appointment('patient', tests.slot(10), tests.slot(10 + :d), 'main', null, true, 'Extraction') as a2 \gset
select public.create_appointment('patient', tests.slot(20), tests.slot(20 + :d), 'main', null, true, 'Future') as future \gset
select public.create_appointment('patient', tests.slot(30), tests.slot(30 + :d), 'main', null, true, 'Cancelled') as gone \gset
select public.cancel_appointment(:'gone');
insert into public.courses (name) values ('Operative') returning id as course \gset
insert into public.requirements (course_id, procedure, required_count, counts_as)
  values (:'course', 'Filling', 3, 'main') returning id as req_main \gset
insert into public.requirements (course_id, procedure, required_count, counts_as)
  values (:'course', 'Assisting', 3, 'assistant') returning id as req_asst \gset
select tests.reset_role();
-- Move three of them into the past (the app can't book there).
update public.appointments set starts_at = starts_at - interval '10 years', ends_at = ends_at - interval '10 years'
where id in (:'a1', :'a2', :'gone');

-- 1. What waits for review: past, not cancelled, mine. Both partners see it, each for themselves.
select tests.act_as(:'alice');
select set_eq('select appointment_id from public.my_appointments_to_review()', array[:'a1'::uuid, :'a2'::uuid],
  'Alice: her two past appointments (not the future or cancelled one)');
select is((select my_role from public.my_appointments_to_review() where appointment_id = :'a1'), 'main', 'with her role');
select tests.act_as(:'bob');
select is((select count(*) from public.my_appointments_to_review()), 2::bigint, 'Bob (assisting) has them too');
select tests.act_as(:'carol');
select is((select count(*) from public.my_appointments_to_review()), 0::bigint, 'an outsider has none');
select throws_ok(format('select public.skip_appointment(%L)', :'a1'), '42501', null, 'an outsider can''t skip it');

-- 2. Count: a log on the appointment's date, in my role; then it's no longer offered.
select tests.act_as(:'alice');
select lives_ok(format('select public.count_appointment(%L, %L)', :'a1', :'req_main'), 'Alice counts a1');
select is((select role::text from public.log_entries where appointment_id = :'a1'), 'main', 'the log has her role');
select is((select performed_on from public.log_entries where appointment_id = :'a1'),
  (select (starts_at at time zone :'tz')::date from public.appointments where id = :'a1'),
  'and the appointment''s local date');
select throws_ok(format('select public.count_appointment(%L, %L)', :'a1', :'req_main'), '23505', null, 'never counted twice');
select throws_ok(format('select public.count_appointment(%L, %L)', :'a2', :'req_asst'), '23514', null,
  'an appointment where I was main can''t count as assisting');
select throws_ok(format('select public.count_appointment(%L, %L)', :'future', :'req_main'), '42501', null,
  'a future appointment can''t be counted');
select throws_ok(format($$insert into public.log_entries (requirement_id, performed_on, role, appointment_id) values (%L, current_date, 'main', %L)$$,
  :'req_main', :'a2'), '42501', null, 'clients can''t link a log to an appointment directly');

-- 3. Skip: gone from the list. Deleting the counted log brings a1 back.
select public.skip_appointment(:'a2');
select is((select count(*) from public.my_appointments_to_review()), 0::bigint, 'nothing left to review');
delete from public.log_entries where appointment_id = :'a1';
select set_eq('select appointment_id from public.my_appointments_to_review()', array[:'a1'::uuid],
  'deleting the log sends a1 back to review');

-- 4. Bob's decisions are his own: Alice's count and skip don't touch his list.
select tests.act_as(:'bob');
select is((select count(*) from public.my_appointments_to_review()), 2::bigint, 'Bob still has both');
select is(tests.visible_rows('public.skipped_appointments'), 0::bigint, 'and can''t see Alice''s skips');
select tests.reset_role();

select * from finish();
rollback;
