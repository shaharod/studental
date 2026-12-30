-- Color palette, display choices, and the booking page's palette (migration 42); one hidden tip at a time (43).
begin;
select plan(28);

select tests.create_user('meredith@test.local') as mer \gset
select tests.create_user('cristina@test.local') as cri \gset
-- Values from the settings, never literals.
select split_part(private.setting_text('appearance.palettes'), ',', 2) as pal,
       split_part(private.setting_text('uiPrefs.homeCoursesView'), ',', 2) as view,
       split_part(private.setting_text('uiPrefs.hiddenTips'), ',', 1) as tip,
       split_part(private.setting_text('uiPrefs.hiddenTips'), ',', 2) as tip2 \gset

select is((select palette from public.profiles where user_id = :'mer'), null, 'no palette until one is chosen');
select is((select ui_prefs from public.profiles where user_id = :'mer'), '{}'::jsonb, 'no display choices at first');

select tests.act_as(:'mer');
select public.set_my_palette(:'pal');
select is((select palette from public.profiles where user_id = :'mer'), :'pal', 'palette saved');
select throws_ok($$select public.set_my_palette('no-such')$$, '22023', null, 'unknown palette refused');
select throws_ok($$select public.set_my_palette(null)$$, '22023', null, 'an empty palette refused');
select throws_ok(format('update public.profiles set palette = %L where user_id = %L', :'pal', :'mer'), '42501', null, 'no direct palette update');

select public.set_my_ui_pref('homeCoursesView', to_jsonb(:'view'::text));
select public.set_my_ui_pref('hiddenTips', jsonb_build_array(:'tip'));
select is((select ui_prefs from public.profiles where user_id = :'mer'),
          jsonb_build_object('homeCoursesView', :'view', 'hiddenTips', jsonb_build_array(:'tip')), 'one key at a time, the other stays');
select public.set_my_ui_pref('hiddenTips', '[]');
select is((select ui_prefs -> 'hiddenTips' from public.profiles where user_id = :'mer'), '[]'::jsonb, 'an empty list is fine');
select throws_ok($$select public.set_my_ui_pref('other', '"x"')$$, '22023', null, 'unknown key refused');
select throws_ok($$select public.set_my_ui_pref('homeCoursesView', '"x"')$$, '22023', null, 'unknown view refused');
select throws_ok($$select public.set_my_ui_pref('hiddenTips', '["x"]')$$, '22023', null, 'unknown tip refused');
select throws_ok(format('select public.set_my_ui_pref(%L, %L)', 'hiddenTips', jsonb_build_array(:'tip', :'tip')), '22023', null, 'the same tip twice refused');
select throws_ok($$select public.set_my_ui_pref('hiddenTips', null)$$, '22023', null, 'null refused');
select throws_ok(format('update public.profiles set ui_prefs = %L where user_id = %L', '{}', :'mer'), '42501', null, 'no direct ui_prefs update');

-- One tip at a time: each change is made on the saved list, whatever the page that asks still shows.
select public.set_my_hidden_tip(:'tip', true);
select public.set_my_hidden_tip(:'tip2', true); -- from a page that never saw the first change
select is((select ui_prefs -> 'hiddenTips' from public.profiles where user_id = :'mer'), jsonb_build_array(:'tip', :'tip2'), 'two changes in a row: both kept');
select public.set_my_hidden_tip(:'tip2', true);
select is((select ui_prefs -> 'hiddenTips' from public.profiles where user_id = :'mer'), jsonb_build_array(:'tip', :'tip2'), 'hidden twice: once in the list');
select public.set_my_hidden_tip(:'tip', false);
select is((select ui_prefs from public.profiles where user_id = :'mer'),
          jsonb_build_object('homeCoursesView', :'view', 'hiddenTips', jsonb_build_array(:'tip2')), 'shown again: only that one leaves, other choices stay');
select throws_ok($$select public.set_my_hidden_tip('x', true)$$, '22023', null, 'unknown hidden tip refused');
select throws_ok($$select public.set_my_hidden_tip(null, true)$$, '22023', null, 'an empty tip refused');
select throws_ok(format('select public.set_my_hidden_tip(%L, null)', :'tip'), '22023', null, 'neither hidden nor shown refused');
reset role;

select is((select ui_prefs from public.profiles where user_id = :'cri'), '{}'::jsonb, 'another user''s display choices are untouched');
select tests.act_as(:'cri');
select public.set_my_hidden_tip(:'tip', false);
select is((select ui_prefs -> 'hiddenTips' from public.profiles where user_id = :'cri'), '[]'::jsonb, 'showing one that was never hidden is fine');
reset role;

select is((select palette from public.profiles where user_id = :'cri'), null, 'another user is untouched');

select tests.act_as(:'mer', false);
select throws_ok(format('select public.set_my_palette(%L)', :'pal'), '42501', null, 'a half login cannot change it');
select throws_ok(format('select public.set_my_hidden_tip(%L, true)', :'tip'), '42501', null, 'a half login cannot hide a tip');
reset role;
select tests.act_as_anon();
select throws_ok(format('select public.set_my_palette(%L)', :'pal'), '42501', null, 'anon cannot set a palette');
select throws_ok($$select public.set_my_ui_pref('hiddenTips', '[]')$$, '42501', null, 'anon cannot set a display choice');
select throws_ok(format('select public.set_my_hidden_tip(%L, true)', :'tip'), '42501', null, 'anon cannot hide a tip');
reset role;

select * from finish();
rollback;
