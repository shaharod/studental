-- Revision 4 step 2: the "fully logged in" claim (sd_ok), the emailed code, trusted browsers,
-- approved passkeys (migration 32). Limits are test inputs passed as arguments, like the server does.
begin;
select plan(29);

select tests.create_user('callie@test.local') as cal \gset
select tests.create_user('arizona@test.local') as ari \gset
select gen_random_uuid() as s1, gen_random_uuid() as s2 \gset
select repeat('a', 64) as h_right, repeat('b', 64) as h_wrong, repeat('c', 64) as browser \gset

-- The hook: a password-only token gets sd_ok = false.
select is(
  (public.sd_access_token_hook(jsonb_build_object('user_id', :'cal', 'claims',
     jsonb_build_object('sub', :'cal', 'session_id', :'s1', 'amr', jsonb_build_array(jsonb_build_object('method', 'password'))))
  ) #>> '{claims,sd_ok}')::boolean, false, 'password alone: not fully logged in');

-- An email link proves the email: sd_ok.
select is(
  (public.sd_access_token_hook(jsonb_build_object('user_id', :'cal', 'claims',
     jsonb_build_object('sub', :'cal', 'session_id', :'s1', 'amr', jsonb_build_array(jsonb_build_object('method', 'recovery'))))
  ) #>> '{claims,sd_ok}')::boolean, true, 'a reset-email link logs in fully');

-- The hook keeps the other claims.
select is(
  public.sd_access_token_hook(jsonb_build_object('user_id', :'cal', 'claims', jsonb_build_object('sub', :'cal', 'role', 'authenticated'))) #>> '{claims,role}',
  'authenticated', 'the hook keeps the other claims');

-- Code: saved, then a second one within resendSec waits.
select is(public.login_code_save(:'s1', :'cal', :'h_right', 10, 60), 'sent', 'a code is saved');
select is(public.login_code_save(:'s1', :'cal', :'h_wrong', 10, 60), 'wait', 'no new code within resendSec');
select is((select waiting from public.login_code_status(:'s1', 3, 60)), true, 'status: a code is waiting');
select ok((select resend_in_sec from public.login_code_status(:'s1', 3, 60)) > 0, 'status: resend has to wait');

-- Wrong, wrong, then used up at maxTries (3 here).
select is(public.login_code_check(:'s1', :'h_wrong', 3), 'wrong', 'a wrong code');
select is(public.login_code_check(:'s1', :'h_wrong', 3), 'wrong', 'another wrong code');
select is(public.login_code_check(:'s1', :'h_wrong', 3), 'used_up', 'the last try uses the code up');
select is(public.login_code_check(:'s1', :'h_right', 3), 'used_up', 'even the right code is refused once used up');

-- A new code (after resendSec) starts over; the right code works once.
update private.login_codes set sent_at = now() - interval '2 minutes' where session_id = :'s1';
select is(public.login_code_save(:'s1', :'cal', :'h_right', 10, 60), 'sent', 'a new code after resendSec');
select is(public.login_code_check(:'s1', :'h_right', 3), 'ok', 'the right code works');
select is(public.login_code_check(:'s1', :'h_right', 3), 'none', 'and only once');

-- An expired code.
select public.login_code_save(:'s2', :'ari', :'h_right', 10, 60);
update private.login_codes set expires_at = now() - interval '1 second' where session_id = :'s2';
select is(public.login_code_check(:'s2', :'h_right', 3), 'expired', 'an expired code is refused');

-- Marked verified (code): the hook now says sd_ok, and the browser is trusted.
select public.login_mark_verified(:'s1', :'cal', 'code', :'browser');
select is(
  (public.sd_access_token_hook(jsonb_build_object('user_id', :'cal', 'claims', jsonb_build_object('sub', :'cal', 'session_id', :'s1'))) #>> '{claims,sd_ok}')::boolean,
  true, 'after the code the session is fully logged in');
select is(
  (public.sd_access_token_hook(jsonb_build_object('user_id', :'ari', 'claims', jsonb_build_object('sub', :'ari', 'session_id', :'s1'))) #>> '{claims,sd_ok}')::boolean,
  false, 'another person can''t borrow that session id');
select is(public.login_browser_trusted(:'cal', :'browser', 14), true, 'the browser is trusted');
select is(public.login_browser_trusted(:'ari', :'browser', 14), false, 'only for that person');
update private.trusted_browsers set verified_at = now() - interval '15 days' where user_id = :'cal';
select is(public.login_browser_trusted(:'cal', :'browser', 14), false, 'trust ends after trustDays');

-- Approved passkeys, with a per-person limit (2 here).
select is(public.passkey_approve(:'cal', gen_random_uuid(), repeat('k', 20), 2), true, 'a passkey is approved');
select public.passkey_approve(:'cal', gen_random_uuid(), repeat('m', 20), 2);
select is(public.passkey_approve(:'cal', gen_random_uuid(), repeat('n', 20), 2), false, 'no more than the limit');
select is(public.passkey_approved_id(:'ari', repeat('k', 20)), null, 'someone else''s passkey is not approved for me');

-- The gate before every API request: a half login gets nothing; a full login and visitors pass.
select tests.act_as(:'cal', false);
select throws_ok($$select public.sd_pre_request()$$, '42501', 'not fully logged in', 'a half login is stopped at the door');
select tests.reset_role();
select tests.act_as(:'cal');
select lives_ok($$select public.sd_pre_request()$$, 'a full login passes');
select tests.reset_role();
select tests.act_as_anon();
select lives_ok($$select public.sd_pre_request()$$, 'a visitor (the booking page) passes');
select tests.reset_role();

-- A removed device's session: blocked at the door, except for this_device() (it learns 'removed').
insert into private.revoked_sessions (session_id, user_id) values (:'s2', :'cal');
select tests.act_as(:'cal');
select set_config('request.jwt.claims', (current_setting('request.jwt.claims')::jsonb || jsonb_build_object('session_id', :'s2'))::text, true);
select set_config('request.path', '/patients', true);
select throws_ok($$select public.sd_pre_request()$$, '42501', 'not fully logged in', 'a removed device gets nothing');
select set_config('request.path', '/rpc/this_device', true);
select lives_ok($$select public.sd_pre_request()$$, 'a removed device may still ask this_device');
select tests.reset_role();

-- Nobody but the server may call these.
select tests.act_as(:'cal');
select throws_ok($$select public.login_mark_verified(gen_random_uuid(), auth.uid(), 'code')$$, '42501', null,
                 'a user cannot mark their own session verified');
select tests.reset_role();

select * from finish();
rollback;
