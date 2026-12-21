-- Week templates + shared-slot notices (migration 21, M2-D).
--   * one notice per partner per action; slots only I see notify nobody; net effect per action
--   * Open the Same, Remove Mine Too, Stop Showing It, OK, seen + count, archive cleanup
--   * templates: save rules, apply (past / booked / already-open skipped, one notice), privacy
-- Settings come from app_settings, never literals.
begin;
select plan(46);

-- A time n grid steps after midnight, d days from today (local).
create or replace function tests.wslot(d integer, n integer) returns timestamptz
language sql stable security definer set search_path = '' as $$
  select ((private.local_today() + d)::timestamp at time zone private.setting_text('calendar.timeZone'))
         + make_interval(mins => n * private.setting_int('appointment.gridMin'))
$$;
-- Notices a person got (as superuser).
create or replace function tests.notices_of(p_user uuid) returns bigint
language sql stable security definer set search_path = '' as $$
  select count(*) from public.schedule_notices where recipient_id = p_user
$$;
grant execute on function tests.wslot(integer, integer), tests.notices_of(uuid) to authenticated;

select private.setting_int('appointment.gridMin') as grid \gset
select private.setting_int('inbox.keepDays') + private.setting_int('inbox.archiveKeepDays') as keep \gset
select private.setting_int('schedule.templateNameMaxLength') as namemax \gset
select private.setting_int('schedule.maxApplyDays') as applymax \gset
-- k grid steps = one hour (as a whole number of steps).
select 60 / private.setting_int('appointment.gridMin') as k \gset

select tests.create_user('mer@test.local') as mer \gset
select tests.create_user('bo@test.local') as bo \gset
select tests.create_user('cy@test.local') as cy \gset
select tests.create_user('stranger@test.local') as stranger \gset
select tests.pair(:'mer', :'bo');
select tests.pair(:'mer', :'cy');

-- 1. A slot shown only to Bo: Bo gets one notice, Cy none. A slot only I see: nobody.
select tests.act_as(:'mer');
select public.add_availability(tests.wslot(8, 10 * :k), tests.wslot(8, 12 * :k), array[:'bo']::uuid[]);
select public.add_availability(tests.wslot(8, 14 * :k), tests.wslot(8, 15 * :k), '{}'::uuid[]);
select tests.reset_role();
select is(tests.notices_of(:'bo'), 1::bigint, 'Bo is told about a slot shown to him');
select is(tests.notices_of(:'cy'), 0::bigint, 'Cy hears nothing about a slot not shown to her');

-- 2. One action, several calls: one notice per partner.
select gen_random_uuid() as act1 \gset
select tests.act_as(:'mer');
select public.add_availability(tests.wslot(9, 10 * :k), tests.wslot(9, 11 * :k), null, :'act1');
select public.add_availability(tests.wslot(10, 10 * :k), tests.wslot(10, 11 * :k), null, :'act1');
select tests.reset_role();
select is((select count(*) from public.schedule_notices where action_id = :'act1'), 2::bigint,
  'two calls of one action: one notice for each of my two partners');
select is((select jsonb_array_length(private.spans_json(opened)) from public.schedule_notices
           where action_id = :'act1' and recipient_id = :'bo'), 2, 'the notice has both times');

-- 3. Opened and removed again in the same action: no notice at all.
select gen_random_uuid() as act2 \gset
select tests.act_as(:'mer');
select public.add_availability(tests.wslot(11, 10 * :k), tests.wslot(11, 11 * :k), null, :'act2');
select public.remove_availability(tests.wslot(11, 10 * :k), tests.wslot(11, 11 * :k), :'act2');
select tests.reset_role();
select is((select count(*) from public.schedule_notices where action_id = :'act2'), 0::bigint,
  'opened then removed in one action: nobody is told');

-- 4. Changing hours in one action: opened and removed in one notice.
select gen_random_uuid() as act3 \gset
select tests.act_as(:'mer');
select public.add_availability(tests.wslot(9, 11 * :k), tests.wslot(9, 12 * :k), null, :'act3');
select public.remove_availability(tests.wslot(9, 10 * :k), tests.wslot(9, 11 * :k), :'act3');
select tests.reset_role();
select is((select array[isempty(opened), isempty(removed)] from public.schedule_notices
           where action_id = :'act3' and recipient_id = :'cy'), array[false, false],
  'moved hours: one notice with both opened and removed');

-- 5. Seen and count.
select tests.act_as(:'bo');
select is((select schedule from public.inbox_counts()), 3, 'Bo has three unread notices');
select public.mark_message_read('schedule', n.id, true) from public.schedule_notices n where n.recipient_id = :'bo';
select is((select schedule from public.inbox_counts()), 0, 'reading them clears the count');
select is((select count(*) from public.my_inbox_notices() where outcome is null), 3::bigint,
  'the notices stay in the Schedule section until answered');
select is((select actor_name from public.my_inbox_notices() limit 1),
  (select first_name from public.profiles where user_id = :'mer'), 'a notice names who made the change');
select tests.reset_role();

-- 6. Open the Same (the notice from step 1).
select id as n1 from public.schedule_notices where recipient_id = :'bo' and action_id not in (:'act1', :'act3') \gset
select tests.act_as(:'bo');
select ok((select can_open_same from public.my_inbox_notices() where id = :'n1'), 'Open the Same is offered');
select is((select added from public.open_the_same(:'n1')), 1, 'Open the Same opens the slot');
select is((select visible_to from public.availability where user_id = :'bo' and during @> tests.wslot(8, 10 * :k)),
  array[:'mer']::uuid[], 'visible to Meredith');
select is((select outcome from public.my_inbox_notices() where id = :'n1'), 'opened_same', 'the notice is answered');
select is((select count(*) from public.my_inbox_notices() where outcome is null), 2::bigint, 'the others are still unanswered');
select throws_ok(format($$select * from public.open_the_same(%L)$$, :'n1'), '55000', null, 'it can''t be answered twice');
select tests.reset_role();
select tests.act_as(:'mer');
select is((select count(*) from public.my_inbox_notices() where actor_id = :'bo'), 1::bigint,
  'Meredith is told that Bo opened the same');
select ok(not (select can_open_same from public.my_inbox_notices() where actor_id = :'bo'),
  'but Open the Same is not offered back (already open)');
select is((select kind from public.my_inbox_notices() where actor_id = :'bo'), 'approved',
  'it says Bo approved, not opened');
select tests.reset_role();

-- 7. Meredith removes it: Remove Mine Too (Bo's slot is shown only to Meredith).
select tests.act_as(:'mer');
select public.remove_availability(tests.wslot(8, 10 * :k), tests.wslot(8, 12 * :k));
select tests.reset_role();
select id as n2 from public.schedule_notices where recipient_id = :'bo' and not isempty(removed)
  and removed @> tests.wslot(8, 10 * :k) \gset
select tests.act_as(:'bo');
select is((select remove_choice from public.my_inbox_notices() where id = :'n2'), 'remove_mine', 'Remove Mine Too is offered');
select is(public.match_removal(:'n2'), 'removed_mine', 'Remove Mine Too removes it');
select ok(not exists (select 1 from public.availability where user_id = :'bo' and during && tstzrange(tests.wslot(8, 10 * :k), tests.wslot(8, 12 * :k))),
  'Bo''s slot is gone');
select tests.reset_role();

-- 8. Stop Showing It: Bo's slot is shown to all his partners (Meredith and Cy).
select tests.pair(:'bo', :'cy');
select tests.act_as(:'bo');
select public.add_availability(tests.wslot(12, 10 * :k), tests.wslot(12, 12 * :k));
select tests.reset_role();
select tests.act_as(:'mer');
select public.add_availability(tests.wslot(12, 10 * :k), tests.wslot(12, 12 * :k));
select public.remove_availability(tests.wslot(12, 10 * :k), tests.wslot(12, 11 * :k));
select tests.reset_role();
select id as n3 from public.schedule_notices where recipient_id = :'bo' and actor_id = :'mer' and not isempty(removed)
  and removed @> tests.wslot(12, 10 * :k) \gset
select tests.act_as(:'bo');
select is((select remove_choice from public.my_inbox_notices() where id = :'n3'), 'stop_showing', 'Stop Showing It is offered');
select is(public.match_removal(:'n3'), 'stopped_showing', 'Stop Showing It');
select is((select visible_to from public.availability where user_id = :'bo' and during @> tests.wslot(12, 10 * :k)),
  array[:'cy']::uuid[], 'the removed hour is now shown only to Cy');
select is((select visible_to from public.availability where user_id = :'bo' and during @> tests.wslot(12, 11 * :k)),
  null::uuid[], 'the rest of the slot is untouched');
select tests.reset_role();

-- 9. OK (Not Now is gone, migration 26); an OK'd notice can still Open the Same.
select tests.act_as(:'bo');
select id as n4 from public.my_inbox_notices() where outcome is null and opened <> '[]' and can_open_same limit 1 \gset
select public.dismiss_notice(:'n4', 'ok');
select is((select outcome from public.my_inbox_notices() where id = :'n4'), 'ok', 'OK is recorded');
select ok((select can_open_same from public.my_inbox_notices() where id = :'n4'), 'an OK''d notice still offers Open the Same');
select throws_ok(format($$select public.dismiss_notice(%L, 'not_now')$$, :'n4'), '22023', null, 'Not Now is refused');
select tests.reset_role();

-- 10. Cleanup after inbox.keepDays (to the archive) + inbox.archiveKeepDays (removed).
update public.schedule_notices set created_at = now() - make_interval(days => :keep + 1),
  answered_at = now() - make_interval(days => :keep + 1) where id = :'n1';
select tests.act_as(:'bo');
select ok(not exists (select 1 from public.my_inbox_notices() where id = :'n1'), 'old answered notices are removed on read');
select tests.reset_role();

-- 11. Templates: save rules.
select extract(dow from private.local_today() + 14)::integer as dow1 \gset
select extract(dow from private.local_today() + 15)::integer as dow2 \gset
select private.local_today() + 14 as d14 \gset
select private.local_today() + 27 as d27 \gset
select tests.act_as(:'mer');
select throws_ok(format($$select public.save_week_template(null, %L, '[{"weekday":1,"from":"10:00","to":"11:00","visibleTo":null}]')$$,
  repeat('x', :namemax + 1)), '22023', null, 'a name that is too long is refused');
select throws_ok($$select public.save_week_template(null, 'A', '[{"weekday":1,"from":"10:00","to":"12:00"},{"weekday":1,"from":"11:00","to":"13:00"}]')$$,
  '22023', 'template rows overlap', 'overlapping rows on one day are refused');
select throws_ok($$select public.save_week_template(null, 'A', '[{"weekday":1,"from":"12:00","to":"11:00"}]')$$,
  '22023', null, 'To must be after From');
select public.save_week_template(null, 'Semester A', jsonb_build_array(
  jsonb_build_object('weekday', :dow1, 'from', '10:00', 'to', '13:00', 'visibleTo', jsonb_build_array(:'bo')),
  jsonb_build_object('weekday', :dow2, 'from', '10:00', 'to', '13:00', 'visibleTo', jsonb_build_array(:'cy')))) as tpl \gset
select is((select jsonb_array_length(rows) from public.my_week_templates() where id = :'tpl'), 2, 'a template with two rows');
select tests.reset_role();
select tests.act_as(:'stranger');
select is((select count(*) from public.my_week_templates()), 0::bigint, 'nobody else sees my templates');
select is(tests.visible_rows('public.week_template_rows'), 0::bigint, 'not even the rows directly');
select throws_ok(format($$select * from public.apply_week_template(%L, current_date, current_date)$$, :'tpl'),
  '42501', null, 'nobody else can apply my template');
select tests.reset_role();

-- 12. Apply: 2 weeks; one time already open is skipped; one notice each for Bo and Cy.
select tests.act_as(:'mer');
select public.add_availability(tests.wslot(21, 0), tests.wslot(21, 24 * :k), '{}'::uuid[]);
select tests.reset_role();
select tests.notices_of(:'bo') as bo_before \gset
select tests.notices_of(:'cy') as cy_before \gset
select tests.act_as(:'mer');
select is((select array[added, skipped] from public.apply_week_template(:'tpl', :'d14', :'d27')),
  array[3, 1], 'two weeks × two rows: three added, the already-open day skipped');
select ok((select visible_to = array[:'bo']::uuid[] from public.availability where user_id = :'mer' and during @> tests.wslot(14, 10 * :k + 1)),
  'each slot has its row''s Visible To');
select throws_ok(format($$select * from public.apply_week_template(%L, current_date, current_date + %s)$$, :'tpl', :applymax),
  '22023', null, 'a range longer than schedule.maxApplyDays is refused');
select tests.reset_role();
select is(tests.notices_of(:'bo') - :bo_before, 1::bigint, 'Bo gets ONE notice for the whole apply');
select is(tests.notices_of(:'cy') - :cy_before, 1::bigint, 'Cy gets ONE notice too');

-- 13. Deleting a template keeps its slots; anon can't call anything.
select tests.act_as(:'mer');
select public.delete_week_template(:'tpl');
select ok(exists (select 1 from public.availability where user_id = :'mer' and during @> tests.wslot(14, 10 * :k + 1)),
  'deleting a template removes no slots');
select tests.reset_role();
select tests.act_as_anon();
select throws_ok($$select * from public.my_inbox_notices()$$, '42501', null, 'anon can''t read notices');
select tests.reset_role();

-- Migration 24: an unanswered notice whose times have all passed must not break the list.
select tests.reset_role();
insert into public.schedule_notices (recipient_id, actor_id, action_id, opened, removed)
values (:'bo', :'mer', gen_random_uuid(),
        tstzmultirange(tstzrange(now() - interval '6 hours', now() - interval '5 hours')),
        tstzmultirange(tstzrange(now() - interval '4 hours', now() - interval '3 hours')));
select tests.act_as(:'bo');
select lives_ok($$select * from public.my_inbox_notices()$$, 'a notice with only past times still lists');
select is((select can_open_same from public.my_inbox_notices() where opened->0->>'end' is not null
           and (opened->0->>'end')::timestamptz < now()), false, 'past times: nothing to open the same');
select tests.reset_role();

select * from finish();
rollback;
