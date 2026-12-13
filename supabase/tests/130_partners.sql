-- Invite a partner, join, leave (migration 14). Settings come from app_settings, never literals.
begin;
select plan(36);

create or replace function tests.slot(n integer) returns timestamptz
language sql stable security definer set search_path = '' as $$
  select (timestamp '2030-01-06 00:00' at time zone private.setting_text('calendar.timeZone'))
         + make_interval(mins => n * private.setting_int('appointment.gridMin'))
$$;
grant execute on function tests.slot(integer) to authenticated;
select private.setting_int('appointment.minDurationMin') / private.setting_int('appointment.gridMin') as d \gset
select private.setting_int('invite.expiryMin') as expiry_min \gset

select tests.create_user('alice@test.local') as alice \gset
select tests.create_user('bob@test.local') as bob \gset
select tests.create_user('carol@test.local') as carol \gset
select tests.create_user('dan@test.local') as dan \gset
select workspace_id as ws_a from public.workspace_members where user_id = :'alice' \gset
select workspace_id as ws_b from public.workspace_members where user_id = :'bob' \gset

-- Bob has free time and a patient before joining.
select tests.act_as(:'bob');
select public.add_availability(tests.slot(0), tests.slot(40));
select public.create_patient() as bob_patient \gset
select tests.reset_role();
-- Give Bob's patient the same code as one of Alice's, to check a clash gets a new code.
select tests.act_as(:'alice');
select public.create_patient() as alice_patient \gset
select tests.reset_role();
update public.patients set code = (select code from public.patients where id = :'alice_patient') where id = :'bob_patient';

-- 1. Invites: anon can't, the token is stored only as a hash, it expires after the setting.
select tests.act_as_anon();
select throws_ok('select public.create_partner_invite()', '42501', null, 'anon cannot make an invite');
select tests.reset_role();
select tests.act_as(:'alice');
select public.create_partner_invite() as tok \gset
select is(tests.visible_rows('public.workspace_invites'), -1::bigint, 'users cannot read invites directly');
select ok(public.my_open_invite_expires_at() is not null, 'Alice sees her open invite');
select is((select status from public.partner_invite_info(:'tok')), 'own', 'my own link says so');
select throws_ok(format('select public.join_partner(%L)', :'tok'), '22023', null, 'I cannot join my own link');
select tests.reset_role();
select is((select count(*) from public.workspace_invites where token_hash = convert_to(:'tok', 'UTF8')), 0::bigint,
  'the token itself is not stored');
select ok((select expires_at from public.workspace_invites where workspace_id = :'ws_a')
          between now() + make_interval(mins => :expiry_min) - interval '1 minute'
              and now() + make_interval(mins => :expiry_min), 'expires after invite.expiryMin');

-- 2. A new invite replaces the old one.
select tests.act_as(:'alice');
select public.create_partner_invite() as tok2 \gset
select is((select status from public.partner_invite_info(:'tok')), 'invalid', 'the old link stops working');
select tests.reset_role();

-- 3. Bob joins.
select tests.act_as(:'bob');
select is((select status from public.partner_invite_info(:'tok2')), 'ok', 'the link works for Bob');
select is((select inviter_name from public.partner_invite_info(:'tok2')), 'alice', 'it names the inviter');
select is((select status from public.partner_invite_info('nonsense')), 'invalid', 'a made-up token is invalid');
select lives_ok(format('select public.join_partner(%L)', :'tok2'), 'Bob joins Alice');
select tests.reset_role();
select is((select workspace_id from public.workspace_members where user_id = :'bob' and status = 'active'), :'ws_a'::uuid,
  'Bob is in Alice''s calendar');
select is((select count(*) from public.workspaces where id = :'ws_b'), 0::bigint, 'Bob''s empty old calendar is gone');
select is((select count(*) from public.availability where user_id = :'bob' and workspace_id = :'ws_a'), 1::bigint,
  'Bob''s free time moved along');
select is((select workspace_id from public.patients where id = :'bob_patient'), :'ws_a'::uuid, 'Bob''s patient moved along');
select isnt((select code from public.patients where id = :'bob_patient'),
            (select code from public.patients where id = :'alice_patient'), 'a clashing code got a new one');
select is((select owner_user_id from public.patients where id = :'bob_patient'), :'bob'::uuid, 'the patient is still Bob''s');

-- 4. Used links can't be used again.
select tests.act_as(:'carol');
select is((select status from public.partner_invite_info(:'tok2')), 'used', 'a used link says so');
select throws_ok(format('select public.join_partner(%L)', :'tok2'), '22023', null, 'a used link fails');
select tests.reset_role();
select tests.act_as(:'alice');
select throws_ok('select public.create_partner_invite()', '23514', null, 'no invite once I have a partner');
select tests.reset_role();

-- 5. An expired link fails.
select tests.act_as(:'carol');
select public.create_partner_invite() as tok3 \gset
select tests.reset_role();
update public.workspace_invites set expires_at = now() - interval '1 second' where used_at is null;
select tests.act_as(:'dan');
select throws_ok(format('select public.join_partner(%L)', :'tok3'), '22023', null, 'an expired link fails');
select tests.reset_role();

-- 6. Appointments together: one past (Alice main), one upcoming with Alice main, one upcoming with Bob main.
select tests.act_as(:'alice');
select public.add_availability(tests.slot(0), tests.slot(40));
select public.create_appointment('patient', tests.slot(0), tests.slot(:d), 'main', :'alice_patient', true, 'Filling') as a_alice \gset
select tests.reset_role();
select tests.act_as(:'bob');
select public.create_appointment('patient', tests.slot(10), tests.slot(10 + :d), 'main', :'bob_patient', true, 'Crown') as a_bob \gset
select public.create_appointment('patient', tests.slot(20), tests.slot(20 + :d), 'main', :'bob_patient', true, 'Check-up') as a_past \gset
select is(public.upcoming_with_partner(), 3, 'three upcoming together');
select tests.reset_role();
-- Make one of them past.
alter table public.appointments disable trigger appointments_check_times;
update public.appointments set starts_at = now() - interval '2 days', ends_at = now() - interval '2 days' + make_interval(mins => :d * private.setting_int('appointment.gridMin'))
where id = :'a_past';
alter table public.appointments enable trigger appointments_check_times;

-- 7. Bob leaves.
select tests.act_as(:'bob');
select lives_ok('select public.leave_partner()', 'Bob leaves');
select tests.reset_role();
select workspace_id as ws_b2 from public.workspace_members where user_id = :'bob' and status = 'active' \gset
select isnt(:'ws_b2'::uuid, :'ws_a'::uuid, 'Bob has a calendar of his own again');
select is((select workspace_id from public.patients where id = :'bob_patient'), :'ws_b2'::uuid, 'Bob''s patient went with him');
select is((select count(*) from public.availability where user_id = :'bob' and workspace_id = :'ws_b2'), 1::bigint,
  'Bob''s free time went with him');
select is((select array_agg(user_id) from public.appointment_participants where appointment_id = :'a_alice'), array[:'alice'::uuid],
  'upcoming, Alice main: stays with Alice, without Bob');
select is((select workspace_id from public.appointments where id = :'a_bob'), :'ws_b2'::uuid,
  'upcoming, Bob main: goes with Bob');
select is((select array_agg(user_id) from public.appointment_participants where appointment_id = :'a_bob'), array[:'bob'::uuid],
  '… without Alice');
select is((select count(*) from public.appointment_participants where appointment_id = :'a_past'), 2::bigint,
  'the past appointment keeps both');

-- 8. History stays readable for both; nothing else of the other is.
select tests.act_as(:'alice');
select is((select count(*) from public.appointments where id = :'a_past'), 1::bigint, 'Alice still sees the past appointment');
select is((select code is not null from public.patients where id = :'bob_patient'), true, 'and its patient code');
select is((select count(*) from public.appointments where id = :'a_bob'), 0::bigint, 'but not Bob''s upcoming one');
select tests.reset_role();
select tests.act_as(:'bob');
select is((select count(*) from public.appointments where id = :'a_past'), 1::bigint, 'Bob still sees the past appointment');
select is((select display_name from public.profiles where user_id = :'alice'), 'alice', 'and Alice''s name on it');
select tests.reset_role();

select * from finish();
rollback;
