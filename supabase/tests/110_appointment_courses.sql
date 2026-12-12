-- An optional course per appointment, per person (stage D2): mine only.
begin;
select plan(9);

create or replace function tests.slot(n integer) returns timestamptz
language sql stable security definer set search_path = '' as $$
  select (timestamp '2030-01-06 00:00' at time zone private.setting_text('calendar.timeZone'))
         + make_interval(mins => n * private.setting_int('appointment.gridMin'))
$$;
grant execute on function tests.slot(integer) to authenticated;
select private.setting_int('appointment.minDurationMin') / private.setting_int('appointment.gridMin') as d \gset

select tests.create_user('alice@test.local') as alice \gset
select tests.create_user('bob@test.local') as bob \gset
select tests.create_user('carol@test.local') as carol \gset
select workspace_id as ws from public.workspace_members where user_id = :'alice' \gset
delete from public.workspace_members where user_id = :'bob';
insert into public.workspace_members (workspace_id, user_id, status) values (:'ws', :'bob', 'active');

select tests.act_as(:'bob');
select public.add_availability(tests.slot(0), tests.slot(40));
insert into public.courses (name) values ('Bob course') returning id as bob_course \gset
select tests.act_as(:'carol');
insert into public.courses (name) values ('Carol course') returning id as carol_course \gset
select tests.act_as(:'alice');
select public.add_availability(tests.slot(0), tests.slot(40));
select public.create_appointment('patient', tests.slot(0), tests.slot(:d), 'main', null, true, 'Filling') as a1 \gset
insert into public.courses (name) values ('Alice course') returning id as alice_course \gset

-- 1. Each participant links their own course.
select lives_ok(format('select public.set_appointment_course(%L, %L)', :'a1', :'alice_course'), 'Alice links her course');
select throws_ok(format('select public.set_appointment_course(%L, %L)', :'a1', :'bob_course'), '23503', null,
  'not someone else''s course');
select tests.act_as(:'bob');
select lives_ok(format('select public.set_appointment_course(%L, %L)', :'a1', :'bob_course'), 'Bob (assisting) links his');
select is((select count(*) from public.appointment_courses), 1::bigint, 'Bob sees only his own link');
select tests.act_as(:'carol');
select throws_ok(format('select public.set_appointment_course(%L, %L)', :'a1', :'carol_course'), '42501', null,
  'an outsider can''t link');
select throws_ok(format($$insert into public.appointment_courses (appointment_id, course_id) values (%L, %L)$$, :'a1', :'carol_course'),
  '42501', null, 'no direct writes');

-- 2. Changing and removing.
select tests.act_as(:'alice');
insert into public.courses (name) values ('Second') returning id as second \gset
select public.set_appointment_course(:'a1', :'second');
select is((select course_id from public.appointment_courses where appointment_id = :'a1'), :'second'::uuid, 'changed');
select public.set_appointment_course(:'a1', null);
select is((select count(*) from public.appointment_courses), 0::bigint, 'removed');

-- 3. Deleting the course drops the link.
select public.set_appointment_course(:'a1', :'second');
delete from public.courses where id = :'second';
select is((select count(*) from public.appointment_courses), 0::bigint, 'deleting the course drops the link');
select tests.reset_role();

select * from finish();
rollback;
