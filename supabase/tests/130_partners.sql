-- Partners (migrations 14 + 16): invite, join, several partners, open slots and who sees them,
-- booking together, remove. Settings come from app_settings, never literals.
begin;
select plan(63);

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

-- Bob has an open slot and a patient before joining.
select tests.act_as(:'bob');
select public.add_availability(tests.slot(0), tests.slot(40));
select public.create_patient() as bob_patient \gset
select tests.reset_role();
select tests.act_as(:'alice');
select public.create_patient() as alice_patient \gset
select tests.reset_role();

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
select is((select count(*) from public.partner_links where user_a = least(:'alice'::uuid, :'bob'::uuid)
           and user_b = greatest(:'alice'::uuid, :'bob'::uuid)), 1::bigint, 'Alice and Bob are partners');
select is((select workspace_id from public.workspace_members where user_id = :'bob' and status = 'active'), :'ws_b'::uuid,
  'Bob keeps his own calendar');
select is((select workspace_id from public.patients where id = :'bob_patient'), :'ws_b'::uuid, 'Bob''s patient stays in it');
select is((select count(*) from public.availability where user_id = :'bob' and workspace_id = :'ws_b'), 1::bigint,
  'Bob''s open slot stays in it');

-- 4. Used links can't be used again; a link between partners says so.
select tests.act_as(:'carol');
select is((select status from public.partner_invite_info(:'tok2')), 'used', 'a used link says so');
select throws_ok(format('select public.join_partner(%L)', :'tok2'), '22023', null, 'a used link fails');
select tests.reset_role();
select tests.act_as(:'alice');
select public.create_partner_invite() as tok4 \gset
select tests.reset_role();
select tests.act_as(:'bob');
select is((select status from public.partner_invite_info(:'tok4')), 'already', 'we are partners already');
select throws_ok(format('select public.join_partner(%L)', :'tok4'), '23505', null, 'joining twice fails');
select tests.reset_role();

-- 5. Several partners: Carol joins Alice too.
select tests.act_as(:'carol');
select lives_ok(format('select public.join_partner(%L)', :'tok4'), 'Carol joins Alice as well');
select tests.reset_role();
select tests.act_as(:'alice');
select is((select array_agg(user_id order by first_name) from public.my_partners()), array[:'bob'::uuid, :'carol'::uuid],
  'Alice has two partners');
select is((select count(*) from public.profiles where user_id in (:'bob', :'carol')), 2::bigint, 'and reads their names');
select tests.reset_role();
select tests.act_as(:'bob');
select is((select count(*) from public.profiles where user_id = :'carol'), 0::bigint, 'Bob can''t read Carol (not his partner)');
select tests.reset_role();

-- 6. An expired link fails.
select tests.act_as(:'carol');
select public.create_partner_invite() as tok3 \gset
select tests.reset_role();
update public.workspace_invites set expires_at = now() - interval '1 second' where used_at is null;
select tests.act_as(:'dan');
select throws_ok(format('select public.join_partner(%L)', :'tok3'), '22023', null, 'an expired link fails');
select tests.reset_role();

-- 7. The partner limit (set to Alice's count for this test).
update private.app_settings set value = to_jsonb(private.partner_count(:'alice')) where key = 'partners.max';
select tests.act_as(:'alice');
select throws_ok('select public.create_partner_invite()', '23514', null, 'no invite at partners.max');
select tests.reset_role();
select tests.act_as(:'dan');
select public.create_partner_invite() as tok5 \gset
select tests.reset_role();
select tests.act_as(:'alice');
select is((select status from public.partner_invite_info(:'tok5')), 'has_partner', 'the link says I''m at the limit');
select throws_ok(format('select public.join_partner(%L)', :'tok5'), '23514', null, 'joining past the limit fails');
select tests.reset_role();
update private.app_settings set value = to_jsonb(private.partner_count(:'alice') + 1) where key = 'partners.max';

-- 8. Open slots: who sees them. Alice open 0..80 (all partners). Bob 0..40 (all) + 50..60 (only him).
select tests.act_as(:'alice');
select public.add_availability(tests.slot(0), tests.slot(80));
select tests.reset_role();
select tests.act_as(:'bob');
select public.add_availability(tests.slot(50), tests.slot(60), '{}');
select throws_ok(format('select public.add_availability(%L, %L, array[%L]::uuid[])', tests.slot(60), tests.slot(70), :'dan'),
  '22023', null, 'a slot can be shown only to my partners');
select is((select count(*) from public.availability where user_id <> :'bob'), 0::bigint, 'Bob can''t read anyone else''s slots');
select is((select array_agg(array[starts_at, ends_at]) from public.shared_open_slots(tests.slot(0), tests.slot(100)) where partner_id = :'alice'),
  array[array[tests.slot(0), tests.slot(40)]], 'Bob and Alice share 0..40, not the slot Bob keeps to himself');
select is((select array_agg(array[starts_at, ends_at]) from public.partner_open_slots(tests.slot(0), tests.slot(100)) where partner_id = :'alice'),
  array[array[tests.slot(0), tests.slot(80)]], 'Bob sees Alice''s own slots on the Open Slots screen');
select tests.reset_role();

-- Changing who sees part of a slot splits it and keeps the rest as it was.
select tests.act_as(:'alice');
select public.add_availability(tests.slot(60), tests.slot(70), array[:'carol'::uuid]);
select is((select count(*) from public.availability where user_id = :'alice'), 3::bigint, 'the slot is split in three');
select public.add_availability(tests.slot(70), tests.slot(75), array[:'carol'::uuid]);
select is((select count(*) from public.availability where user_id = :'alice' and visible_to = array[:'carol'::uuid]), 1::bigint,
  'touching slots with the same choice are joined');
select tests.reset_role();

-- 9. Booking together.
select tests.act_as(:'carol');
select public.add_availability(tests.slot(0), tests.slot(80));
select tests.reset_role();
select tests.act_as(:'alice');
select public.create_appointment('patient', tests.slot(0), tests.slot(:d), 'main', :'alice_patient', :'carol', 'Filling') as a_carol \gset
select throws_ok(format('select public.create_appointment(''patient'', %L, %L, ''main'', null, %L, ''Filling'')', tests.slot(20), tests.slot(20 + :d), :'dan'),
  '42501', null, 'I can''t book someone who isn''t my partner');
select tests.reset_role();
select tests.act_as(:'bob');
select ok(not exists (select 1 from public.partner_open_slots(tests.slot(0), tests.slot(100))
                      where partner_id = :'alice' and starts_at < tests.slot(:d)),
  'Alice''s appointment with Carol is not open for Bob (and he doesn''t learn what it is)');
select is(public.partner_is_open(:'alice', tests.slot(10), tests.slot(10 + :d)), true, 'partner_is_open: yes');
select is(public.partner_is_open(:'alice', tests.slot(60), tests.slot(60 + :d)), false, 'partner_is_open: not in a slot hidden from me');
select ok(not exists (select 1 from public.partner_open_slots(tests.slot(0), tests.slot(100))
                      where partner_id = :'alice' and starts_at < tests.slot(70) and ends_at > tests.slot(60)),
  'a slot hidden from me isn''t on my Open Slots screen either');
select public.add_availability(tests.slot(60), tests.slot(70));
select is(public.me_open_for(:'alice', tests.slot(50), tests.slot(50 + :d)), false, 'me_open_for: not in my slot hidden from Alice');
select is(public.me_open_for(null, tests.slot(50), tests.slot(50 + :d)), true, 'me_open_for: alone, any of my slots');
select throws_ok(format('select public.create_appointment(''patient'', %L, %L, ''main'', null, %L, ''Crown'')', tests.slot(50), tests.slot(50 + :d), :'alice'),
  '23514', null, 'I can''t book my partner into my slot that is hidden from them');
select throws_ok(format('select public.create_appointment(''patient'', %L, %L, ''assistant'', null, %L, ''Crown'')', tests.slot(60), tests.slot(60 + :d), :'alice'),
  '23514', null, 'I can''t book into my partner''s slot that is hidden from me');
select public.create_appointment('patient', tests.slot(10), tests.slot(10 + :d), 'assistant', null, :'alice', 'Crown') as a_alice \gset
select public.create_appointment('patient', tests.slot(20), tests.slot(20 + :d), 'main', :'bob_patient', :'alice', 'Bridge') as a_bob \gset
select public.create_appointment('patient', tests.slot(30), tests.slot(30 + :d), 'main', :'bob_patient', :'alice', 'Check-up') as a_past \gset
select is(public.upcoming_with_partner(:'alice'), 3, 'three upcoming together');
select tests.reset_role();
select is((select workspace_id from public.appointments where id = :'a_alice'), :'ws_a'::uuid,
  'as assistant: the appointment lives in the main''s calendar');
select is((select p.owner_user_id from public.patients p join public.appointments a on a.patient_id = p.id where a.id = :'a_alice'),
  :'alice'::uuid, '… and the new patient is the main''s');
select tests.act_as(:'carol');
select is(public.partner_is_open(:'alice', tests.slot(60), tests.slot(60 + :d)), true, 'Carol sees the slot Alice showed only her');
select tests.reset_role();
-- Make one of them past.
alter table public.appointments disable trigger appointments_check_times;
update public.appointments set starts_at = now() - interval '2 days', ends_at = now() - interval '2 days' + make_interval(mins => :d * private.setting_int('appointment.gridMin'))
where id = :'a_past';
alter table public.appointments enable trigger appointments_check_times;
select tests.act_as(:'bob');
select public.add_availability(tests.slot(90), tests.slot(95), array[:'alice'::uuid]);
select tests.reset_role();

-- 10. Alice removes Bob.
select tests.act_as(:'alice');
select throws_ok(format('select public.remove_partner(%L)', :'dan'), '23514', null, 'removing a non-partner fails');
select lives_ok(format('select public.remove_partner(%L)', :'bob'), 'Alice removes Bob');
select tests.reset_role();
select is((select count(*) from public.partner_links where :'bob'::uuid in (user_a, user_b)), 0::bigint, 'the link is gone');
select is((select count(*) from public.partner_links where :'carol'::uuid in (user_a, user_b)), 1::bigint, 'Carol is still Alice''s partner');
select is((select array_agg(user_id) from public.appointment_participants where appointment_id = :'a_alice'), array[:'alice'::uuid],
  'upcoming, Alice main: stays with Alice, without Bob');
select is((select array_agg(user_id) from public.appointment_participants where appointment_id = :'a_bob'), array[:'bob'::uuid],
  'upcoming, Bob main: stays with Bob, without Alice');
select is((select workspace_id from public.appointments where id = :'a_bob'), :'ws_b'::uuid, '… in Bob''s calendar');
select is((select count(*) from public.appointment_participants where appointment_id = :'a_past'), 2::bigint,
  'the past appointment keeps both');
select is((select visible_to from public.availability where user_id = :'bob' and during @> tests.slot(90)), '{}'::uuid[],
  'Bob''s slot shown only to Alice is now only his');

-- 11. History stays readable for both; nothing else of the other is.
select tests.act_as(:'alice');
select is((select count(*) from public.appointments where id = :'a_past'), 1::bigint, 'Alice still sees the past appointment');
select is((select count(*) from public.appointments where id = :'a_bob'), 0::bigint, 'but not Bob''s upcoming one');
select is((select count(*) from public.shared_open_slots(tests.slot(0), tests.slot(100)) where partner_id = :'bob'), 0::bigint,
  'no shared open slots with Bob any more');
select tests.reset_role();
select tests.act_as(:'bob');
select is((select display_name from public.profiles where user_id = :'alice'), 'alice', 'Bob still reads Alice''s name on it');
select tests.reset_role();

-- 12. The Show panel: mine only; only partners are kept.
select tests.act_as(:'alice');
select public.set_calendar_show(array[:'carol'::uuid, :'dan'::uuid], true, array[:'dan'::uuid], true);
select is((select hidden_shared from public.calendar_show), array[:'carol'::uuid], 'the Show choice keeps partners…');
select is((select hidden_with from public.calendar_show), '{}'::uuid[], '… and drops anyone else');
select tests.reset_role();
select tests.act_as(:'carol');
select is((select count(*) from public.calendar_show), 0::bigint, 'nobody reads another person''s Show choice');
select tests.reset_role();

select * from finish();
rollback;
