-- Language + "address me as" on the profile (HE stage, migration 41).
begin;
select plan(9);

select tests.create_user('meredith@test.local') as mer \gset
select gen_random_uuid() as heb \gset
insert into auth.users (id, instance_id, aud, role, email, encrypted_password, email_confirmed_at, raw_user_meta_data, created_at, updated_at)
values (:'heb', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'cristina@test.local', '', now(),
        jsonb_build_object('first_name', 'Cristina', 'locale', 'he'), now(), now());

select is((select locale from public.profiles where user_id = :'mer'), null, 'no language at sign-up = null (follow the browser)');
select is((select locale from public.profiles where user_id = :'heb'), 'he', 'the sign-up language is kept');

select tests.act_as(:'mer');
select public.set_my_language('he', 'f');
select is((select locale || address_as from public.profiles where user_id = :'mer'), 'hef', 'language + address-as saved');
select public.set_my_language(null, '');
select is((select locale || coalesce(address_as, '-') from public.profiles where user_id = :'mer'), 'he-', 'null keeps the language, empty clears address-as');
select throws_ok($$select public.set_my_language('fr', null)$$, '22023', null, 'unknown language refused');
select throws_ok($$select public.set_my_language(null, 'x')$$, '22023', null, 'unknown address-as refused');
select throws_ok(format('update public.profiles set locale = %L where user_id = %L', 'en', :'mer'), '42501', null, 'no direct column update');
reset role;

select tests.act_as(:'mer', false);
select throws_ok($$select public.set_my_language('en', null)$$, '42501', null, 'a half login cannot change it');
reset role;
select tests.act_as_anon();
select throws_ok($$select public.set_my_language('en', null)$$, '42501', null, 'anon cannot call it');
reset role;

select * from finish();
rollback;
