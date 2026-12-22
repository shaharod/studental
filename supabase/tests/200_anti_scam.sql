-- Anti-scam rules (migration 27, M5 L1):
--   * names are letters only (any language), at set_my_name and at sign-up
--   * no web addresses in procedure names, the booking link's address and note
--   * partners get a name-change notice (Schedule inbox, pushed); it goes with either account
-- Settings come from app_settings, never literals.
begin;
select plan(34);

-- ----- names -----
select ok(private.name_ok(n), 'letters ok: ' || n)
from unnest(array['Meredith', 'Mary-Jane', 'O''Brien', 'Jo Ann', 'José', 'Zoë',
                  'שָׁלוֹם', 'ג׳ורג׳', 'محمد', 'नमस्ते']) n;
select ok(not private.name_ok(n), 'refused: ' || n)
from unnest(array['user1', 'www.x.com', 'a.b', '@cristina', '-Bob', 'Bo$', 'call 0501234567']) n;

select tests.create_user('mer@test.local') as mer \gset
select tests.create_user('cy@test.local') as cy \gset
select tests.create_user('bo@test.local') as bo \gset
select tests.create_user('stranger@test.local') as stranger \gset
select tests.pair(:'mer', :'cy');
select tests.pair(:'mer', :'bo');

select throws_ok($$insert into auth.users (id, instance_id, aud, role, email, encrypted_password, raw_user_meta_data, created_at, updated_at)
  values (gen_random_uuid(), '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'x@test.local', '',
          '{"first_name": "visit evil.com", "last_name": "Grey"}', now(), now())$$,
  '22023', null, 'sign-up refuses a name with a web address (even straight through the auth API)');

select tests.act_as(:'mer');
select throws_ok($$select public.set_my_name('Meredith2', 'Grey')$$, '22023', 'a name may only have letters', 'set_my_name: digits refused');
select throws_ok($$select public.set_my_name('Meredith', 'grey.com')$$, '22023', 'a name may only have letters', 'set_my_name: dots refused');

-- ----- name-change notices -----
select lives_ok($$select public.set_my_name('Meredith', 'Grey')$$, 'I change my name');
select tests.reset_role();
select is((select count(*)::integer from public.schedule_notices where actor_id = :'mer' and kind = 'name_change'), 2,
  'each partner gets one notice (the stranger none)');
select is((select old_name || ' -> ' || new_name from public.schedule_notices where recipient_id = :'cy' and kind = 'name_change'),
  'mer -> Meredith Grey', 'the notice keeps the old and the new full name');

select tests.act_as(:'mer');
select lives_ok($$select public.set_my_name(' Meredith ', 'Grey')$$, 'the same name again');
select tests.reset_role();
select is((select count(*)::integer from public.schedule_notices where actor_id = :'mer' and kind = 'name_change'), 2,
  'no new notice when the name did not change');

select tests.act_as(:'cy');
select is((select kind || '|' || old_name || '|' || new_name || '|' || can_open_same::text
           from public.my_inbox_notices() where kind = 'name_change'),
  'name_change|mer|Meredith Grey|false', 'my_inbox_notices shows it, with no Open the Same');
select is((select schedule from public.inbox_counts()), 1, 'it counts as unread');
select tests.reset_role();

-- Push: a name-change notice has no times but is still sent.
insert into public.push_subscriptions (user_id, endpoint, p256dh, auth) values (:'bo', 'https://push.test/bo', 'k', 'a');
select tests.act_as(:'mer');
select lives_ok($$select public.set_my_name('Meredith', 'Shepherd')$$, 'another change');
select tests.reset_role();
select is((select notice_kind || '|' || skip::text || '|' || new_name from public.push_take(100) where user_id = :'bo'),
  'name_change|false|Meredith Shepherd', 'push_take sends it with the names');

-- Deleting either account removes the names: both keys cascade (the delete itself is Delete My Account's job).
select is((select string_agg(a.attname || '=' || c.confdeltype::text, ',' order by a.attname)
           from pg_constraint c join pg_attribute a on a.attrelid = c.conrelid and a.attnum = any(c.conkey)
           where c.conrelid = 'public.schedule_notices'::regclass and c.contype = 'f'
             and c.confrelid = 'auth.users'::regclass),
  'actor_id=c,recipient_id=c', 'notices go with the actor''s or the recipient''s account (on delete cascade)');

-- ----- no web addresses -----
select throws_ok($$select private.clean_title('Filling, pay at evil.com')$$, '22023',
  'web addresses are not allowed in the procedure', 'procedure name');
select throws_ok($$select private.clean_text('see https://x', 'appointment.titleMaxLength', 'a procedure')$$, '22023',
  'web addresses are not allowed in the procedure', 'log-entry procedure');
select throws_ok($$select private.clean_optional('bit.ly/pay', 200, 'note')$$, '22023',
  'web addresses are not allowed in the note', 'booking note');
select is(private.clean_optional('Clinic 3, second floor', 200, 'address'), 'Clinic 3, second floor', 'a plain address is fine');

select * from finish();
rollback;
