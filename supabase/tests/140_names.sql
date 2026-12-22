-- First and last name (migration 15). Settings come from app_settings, never literals.
begin;
select plan(11);

select private.setting_int('profile.nameMaxLength') as max_len \gset
select private.setting_text('text.defaultFirstName') as default_first \gset

-- Sign-up with first and last name.
create or replace function tests.create_named_user(p_email text, p_meta jsonb) returns uuid
language plpgsql security definer set search_path = ''
as $$
declare v_id uuid := gen_random_uuid();
begin
  insert into auth.users (id, instance_id, aud, role, email, encrypted_password,
                          email_confirmed_at, raw_user_meta_data, created_at, updated_at)
  values (v_id, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated',
          p_email, '', now(), p_meta, now(), now());
  return v_id;
end $$;

select tests.create_named_user('mer@test.local', '{"first_name": " Meredith ", "last_name": "Grey"}') as mer \gset
select tests.create_named_user('old@test.local', '{"display_name": "Addison Forbes Montgomery"}') as old \gset
select tests.create_named_user('none@test.local', '{}') as none \gset

select is((select first_name || '|' || last_name from public.profiles where user_id = :'mer'), 'Meredith|Grey', 'sign-up keeps first and last name');
select is((select display_name from public.profiles where user_id = :'mer'), 'Meredith', 'display_name is the first name');
select is((select first_name || '|' || last_name from public.profiles where user_id = :'old'), 'Addison|Forbes Montgomery',
  'an old single name is split at the first space');
select is((select first_name || '|' || last_name from public.profiles where user_id = :'none'), :'default_first' || '|',
  'no name: text.defaultFirstName (migration 27; the email''s first part may have digits or dots)');

-- Changing my name.
select tests.act_as(:'mer');
select lives_ok($$select public.set_my_name('  Mer  ', 'Grey   Sloan')$$, 'I can change my name');
select tests.reset_role();
select is((select first_name || '|' || last_name || '|' || display_name from public.profiles where user_id = :'mer'),
  'Mer|Grey Sloan|Mer', 'spaces tidied; display_name follows');

select tests.act_as(:'mer');
select throws_ok($$select public.set_my_name('   ', 'Grey')$$, '22023', null, 'a first name is required');
select throws_ok(format('select public.set_my_name(%L, %L)', repeat('a', :max_len + 1), 'x'), '22023', null,
  'not longer than profile.nameMaxLength');
select throws_ok($$update public.profiles set first_name = 'X'$$, '42501', null, 'no direct writes to names');
select tests.reset_role();
select is((select first_name from public.profiles where user_id = :'old'), 'Addison', 'set_my_name changes only my own row');

select tests.act_as_anon();
select throws_ok($$select public.set_my_name('A', 'B')$$, '42501', null, 'anon cannot');
select tests.reset_role();

select * from finish();
rollback;
