-- Titles (the procedure), private bookings, and moving solo appointments (migration 5).
begin;
select plan(17);

create or replace function tests.slot(n integer) returns timestamptz
language sql stable security definer set search_path = '' as $$
  select (timestamp '2030-01-06 00:00' at time zone private.setting_text('calendar.timeZone'))
         + make_interval(mins => n * private.setting_int('appointment.gridMin'))
$$;
grant execute on function tests.slot(integer) to authenticated;
select private.setting_int('appointment.minDurationMin') / private.setting_int('appointment.gridMin') as d \gset
select repeat('x', private.setting_int('appointment.titleMaxLength') + 1) as too_long \gset

select tests.create_user('alice@test.local') as alice \gset
select tests.create_user('bob@test.local') as bob \gset
select workspace_id as ws from public.workspace_members where user_id = :'alice' \gset
delete from public.workspace_members where user_id = :'bob';
insert into public.workspace_members (workspace_id, user_id, status) values (:'ws', :'bob', 'active');

-- Alice is free at slots 0..10, Bob at slots 0..20.
select tests.act_as(:'alice');
select public.add_availability(tests.slot(0), tests.slot(10));
select tests.reset_role();
select tests.act_as(:'bob');
select public.add_availability(tests.slot(0), tests.slot(20));
select tests.reset_role();

select tests.act_as(:'alice');

-- Titles.
select public.create_appointment('patient', tests.slot(0), tests.slot(:d), 'main', null, true, '  Root canal  ') as shared \gset
select throws_ok(
  format('select public.create_appointment(''patient'', %L, %L, ''main'', null, false, ''   '')', tests.slot(5), tests.slot(5 + :d)),
  '22023', null, 'a blank title is rejected');
select throws_ok(
  format('select public.create_appointment(''patient'', %L, %L, ''main'', null, false, %L)', tests.slot(5), tests.slot(5 + :d), :'too_long'),
  '22023', null, 'a too-long title is rejected');
select throws_ok('select title from public.appointments', '42501', null,
                 'clients cannot read titles from the table directly');
select is((select title from public.my_appointment_titles(tests.slot(0), tests.slot(30)) where appointment_id = :'shared'),
          'Root canal', 'I can read my appointment''s title (trimmed)');

-- Private booking: outside my free time, only me, free time unchanged.
select lives_ok(
  format('select public.create_appointment(''patient'', %L, %L, ''main'', null, false, ''Filling'', true)', tests.slot(30), tests.slot(30 + :d)),
  'a private booking works outside my free time');
select is((select count(*) from public.availability where user_id = :'alice'), 1::bigint,
          'a private booking does not change my free time');
select id as priv from public.appointments where starts_at = tests.slot(30) \gset
select throws_ok(
  format('select public.create_appointment(''patient'', %L, %L, ''main'', null, true, ''Filling'', true)', tests.slot(40), tests.slot(40 + :d)),
  '22023', null, 'a private booking cannot include the partner');
select throws_ok(
  format('select public.create_appointment(''patient'', %L, %L, ''assistant'', null, false, ''Filling'', true)', tests.slot(40), tests.slot(40 + :d)),
  '22023', null, 'a private booking cannot be as assistant');
select throws_ok(
  format('select public.create_appointment(''patient'', %L, %L, ''main'', null, false, ''Filling'')', tests.slot(40), tests.slot(40 + :d)),
  '23514', null, 'without "private", booking outside my free time is still refused');

-- Moving: alone = anywhere; with my partner = both must be free.
select lives_ok(
  format('select public.move_appointment(%L, %L, %L)', :'priv', tests.slot(50), tests.slot(50 + :d)),
  'an appointment with only me in it can be moved outside free time');
select throws_ok(
  format('select public.move_appointment(%L, %L, %L)', :'shared', tests.slot(12), tests.slot(12 + :d)),
  '23514', null, 'an appointment with my partner still needs us both free');

-- Renaming.
select public.rename_appointment(:'shared', 'Crown');
select is((select title from public.my_appointment_titles(tests.slot(0), tests.slot(30)) where appointment_id = :'shared'),
          'Crown', 'the owner can rename the appointment');
select tests.reset_role();

-- Bob: sees the shared title (he's in it), not Alice's private one; suggestions come from his own appointments.
select tests.act_as(:'bob');
select is((select count(*) from public.my_appointment_titles(tests.slot(0), tests.slot(60))), 1::bigint,
          'the partner sees only titles of appointments they are in');
select throws_ok(format('select public.rename_appointment(%L, ''Hacked'')', :'priv'), '42501', null,
                 'the partner cannot rename my private appointment');
-- Only the owner (main) may change an appointment: Bob assists in "shared" but can't change it.
select throws_ok(format('select public.rename_appointment(%L, ''Bob was here'')', :'shared'), '42501', null,
                 'the assistant cannot rename');
select throws_ok(format('select public.move_appointment(%L, %L, %L)', :'shared', tests.slot(1), tests.slot(1 + :d)),
                 '42501', null, 'the assistant cannot move');
select throws_ok(format('select public.cancel_appointment(%L)', :'shared'), '42501', null,
                 'the assistant cannot cancel');
select tests.reset_role();

select * from finish();
rollback;
