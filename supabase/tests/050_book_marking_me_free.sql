-- "Mark me free and book": both happen, or neither.
begin;
select plan(4);

create or replace function tests.slot(n integer) returns timestamptz
language sql stable security definer set search_path = '' as $$
  select (timestamp '2030-01-06 00:00' at time zone private.setting_text('calendar.timeZone'))
         + make_interval(mins => n * private.setting_int('appointment.gridMin'))
$$;
grant execute on function tests.slot(integer) to authenticated;
select private.setting_int('appointment.minDurationMin') / private.setting_int('appointment.gridMin') as d \gset

select tests.create_user('alice@test.local') as alice \gset
select tests.create_user('bob@test.local') as bob \gset
select workspace_id as ws from public.workspace_members where user_id = :'alice' \gset
delete from public.workspace_members where user_id = :'bob';
insert into public.workspace_members (workspace_id, user_id, status) values (:'ws', :'bob', 'active');

-- Bob is free at slots 0..10; Alice has marked nothing.
select tests.act_as(:'bob');
select public.add_availability(tests.slot(0), tests.slot(10));
select tests.reset_role();

select tests.act_as(:'alice');
select lives_ok(
  format('select public.create_appointment_marking_me_free(''patient'', %L, %L)', tests.slot(0), tests.slot(:d)),
  'booking while marking myself free works when my partner is free');
select is((select count(*) from public.availability where user_id = :'alice'), 1::bigint,
          'my free time was added');

-- Bob isn't free at slot 20: the booking fails, and Alice's free time is not added.
select throws_ok(
  format('select public.create_appointment_marking_me_free(''patient'', %L, %L)', tests.slot(20), tests.slot(20 + :d)),
  '23514', null, 'still refused when my partner is not free');
select is((select count(*) from public.availability where user_id = :'alice' and during && tstzrange(tests.slot(20), tests.slot(20 + :d))),
          0::bigint, 'and my free time is not added when the booking fails');
select tests.reset_role();

select * from finish();
rollback;
