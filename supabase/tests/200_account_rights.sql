-- Users' rights (migration 28, L3): consent with version + time, Download My Data,
-- Delete My Account ("a former partner" on past shared appointments).
-- Settings come from app_settings, never literals.
begin;
select plan(33);

create or replace function tests.slot(n integer) returns timestamptz
language sql stable security definer set search_path = '' as $$
  select (timestamp '2030-01-06 00:00' at time zone private.setting_text('calendar.timeZone'))
         + make_interval(mins => n * private.setting_int('appointment.gridMin'))
$$;
grant execute on function tests.slot(integer) to authenticated;
select private.setting_int('appointment.minDurationMin') / private.setting_int('appointment.gridMin') as d \gset
select private.setting_text('legal.version') as legal_version \gset
select private.setting_bool('auth.requireMfa') as mfa \gset

select tests.create_user('meredith@test.local') as meredith \gset
select tests.create_user('derek@test.local') as derek \gset
select tests.create_user('cristina@test.local') as cristina \gset
select tests.pair(:'meredith', :'derek');
select workspace_id as ws_m from public.workspace_members where user_id = :'meredith' \gset
select workspace_id as ws_d from public.workspace_members where user_id = :'derek' \gset

-- -----------------------------------------------------------------------------
-- 1. Consent
-- -----------------------------------------------------------------------------
-- Sign-up with the box ticked (the form sends the current version).
insert into auth.users (id, instance_id, aud, role, email, encrypted_password, email_confirmed_at, raw_user_meta_data, created_at, updated_at)
values (gen_random_uuid(), '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'izzie@test.local', '', now(),
        jsonb_build_object('first_name', 'Izzie', 'last_name', 'Stevens', 'legal_version', :'legal_version'), now(), now())
returning id as izzie \gset
-- An old or made-up version is not saved.
insert into auth.users (id, instance_id, aud, role, email, encrypted_password, email_confirmed_at, raw_user_meta_data, created_at, updated_at)
values (gen_random_uuid(), '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'george@test.local', '', now(),
        jsonb_build_object('first_name', 'George', 'last_name', 'OMalley', 'legal_version', 'old-' || :'legal_version'), now(), now())
returning id as george \gset

select is((select version from public.legal_consents where user_id = :'izzie'), :'legal_version', 'sign-up saves the current version');
select ok((select accepted_at from public.legal_consents where user_id = :'izzie') > now() - interval '1 minute', '… and the time');
select is((select count(*) from public.legal_consents where user_id = :'george'), 0::bigint, 'another version is not saved');
select ok((select first_name from public.profiles where user_id = :'izzie') is not null, 'the profile is still made');

select tests.act_as(:'izzie');
select is(public.legal_accepted(), true, 'Izzie accepted the current version');
select is(tests.visible_rows('public.legal_consents'), 1::bigint, 'I see my own consent');
select tests.reset_role();
select tests.act_as(:'george');
select is(public.legal_accepted(), false, 'George has to accept');
select is(tests.visible_rows('public.legal_consents'), 0::bigint, 'I don''t see other people''s consents');
select throws_ok(format('select public.accept_legal(%L)', 'old-' || :'legal_version'), '23514', null, 'only the current version can be accepted');
select lives_ok(format('select public.accept_legal(%L)', :'legal_version'), 'George accepts');
select lives_ok(format('select public.accept_legal(%L)', :'legal_version'), 'accepting twice is harmless');
select is(public.legal_accepted(), true, 'now he has');
select throws_ok('insert into public.legal_consents (user_id, version) values (auth.uid(), ''x'')', '42501', null,
  'users can''t write consents directly');
select tests.reset_role();
select tests.act_as_anon();
select throws_ok(format('select public.accept_legal(%L)', :'legal_version'), '42501', null, 'anon can''t accept');
select throws_ok('select public.delete_my_account()', '42501', null, 'anon can''t delete');
select throws_ok('select public.my_data_export()', '42501', null, 'anon can''t export');
select tests.reset_role();

-- -----------------------------------------------------------------------------
-- 2. Shared calendar for the next parts
-- -----------------------------------------------------------------------------
select tests.act_as(:'meredith');
select public.add_availability(tests.slot(0), tests.slot(80));
select public.create_patient() as m_patient \gset
select tests.reset_role();
select tests.act_as(:'derek');
select public.add_availability(tests.slot(0), tests.slot(80), array[:'meredith'::uuid]);
select public.create_patient() as d_patient \gset
-- Derek's (main): one upcoming, one to make past. Meredith assists.
select public.create_appointment('patient', tests.slot(0), tests.slot(:d), 'main', :'d_patient', :'meredith', 'Crown') as a_up \gset
select public.create_appointment('patient', tests.slot(10), tests.slot(10 + :d), 'main', :'d_patient', :'meredith', 'Bridge') as a_past \gset
select tests.reset_role();
-- Meredith's own, Derek assists; and one Meredith booked as assistant in Derek's calendar.
select tests.act_as(:'meredith');
select public.create_appointment('patient', tests.slot(20), tests.slot(20 + :d), 'main', :'m_patient', :'derek', 'Filling') as a_mine \gset
select public.create_appointment('patient', tests.slot(30), tests.slot(30 + :d), 'assistant', :'d_patient', :'derek', 'Check-up') as a_booked \gset
select tests.reset_role();
alter table public.appointments disable trigger appointments_check_times;
update public.appointments
set starts_at = now() - case when id = :'a_past' then interval '2 days' else interval '3 days' end,
    ends_at = now() - case when id = :'a_past' then interval '2 days' else interval '3 days' end
              + make_interval(mins => :d * private.setting_int('appointment.gridMin'))
where id in (:'a_past', :'a_booked');
alter table public.appointments enable trigger appointments_check_times;
-- Derek's open link that offers time with Meredith.
insert into public.booking_links (workspace_id, owner_user_id, patient_id, partner_user_id, title, duration_min, date_from, date_to, token, status)
values (:'ws_d', :'derek', :'d_patient', :'meredith', 'Crown', 60, current_date, current_date + 7, 'tok-' || gen_random_uuid(), 'open')
returning id as d_link \gset

-- -----------------------------------------------------------------------------
-- 3. Download My Data
-- -----------------------------------------------------------------------------
select tests.act_as(:'meredith');
select public.my_data_export() as export \gset
select tests.reset_role();
select is((:'export'::jsonb -> 'account' ->> 'firstName'), 'meredith', 'export: my name');
select is(jsonb_array_length(:'export'::jsonb -> 'appointments'), 4, 'export: the 4 appointments I''m in');
select is(jsonb_array_length(:'export'::jsonb -> 'patients'), 1, 'export: my patient (code only)');
select ok(not ((:'export')::text ilike '%cristina%'), 'export: nothing of a stranger');
select is((:'export'::jsonb -> 'partners' -> 0 ->> 'firstName'), 'derek', 'export: my partner');

-- -----------------------------------------------------------------------------
-- 4. Delete My Account (the app part, then the login record as the admin API does)
-- -----------------------------------------------------------------------------
select tests.act_as(:'meredith', 'aal1');
select throws_ok('select public.delete_my_account()', '42501', null, 'without finishing 2FA (when required) it is refused')
  where :'mfa'::boolean;
select pass('2FA not required: skipped') where not :'mfa'::boolean;
select tests.reset_role();
select tests.act_as(:'meredith');
select lives_ok('select public.delete_my_account()', 'Meredith deletes her account');
select tests.reset_role();
delete from auth.users where id = :'meredith';

select is((select count(*) from public.appointments where id = :'a_mine'), 0::bigint, 'her own appointment is gone');
select is((select count(*) from public.patients where owner_user_id = :'meredith'), 0::bigint, 'her patients are gone');
select is((select count(*) from public.workspaces where id = :'ws_m'), 0::bigint, 'her calendar is gone');
select is((select array_agg(user_id) from public.appointment_participants where appointment_id = :'a_up'), array[:'derek'::uuid],
  'Derek''s upcoming appointment stays, without her');
select is((select count(*) from public.appointment_participants where appointment_id = :'a_past' and user_id is null), 1::bigint,
  'Derek''s past appointment keeps "a former partner"');
select is((select created_by from public.appointments where id = :'a_booked'), null::uuid, '"booked by" becomes a former partner');
select ok(not exists (select 1 from public.availability where :'meredith'::uuid = any (visible_to)), 'she is out of "visible to"');
select is((select status from public.booking_links where id = :'d_link'), 'cancelled', 'Derek''s link with her stops');
select is((select count(*) from public.profiles where user_id = :'meredith'), 0::bigint, 'her profile is gone');
select is((select count(*) from public.partner_links where :'meredith'::uuid in (user_a, user_b)), 0::bigint, 'the partner link is gone');

select * from finish();
rollback;
