-- L6 M2 (migration 30, 44): the limit on emails strangers can make the app send.
-- Limits come from app_settings, never literals.
begin;
select plan(13);

select private.setting_int('rateLimit.email.perEmailMax') as per_email \gset
select private.setting_int('rateLimit.email.resetPerEmailMax') as per_reset \gset
select private.setting_int('rateLimit.email.perIpMax') as per_ip \gset

-- Nobody but the server may call them.
select tests.act_as_anon();
select throws_ok($$select public.email_rate_hit('ip-a', 'mail-a', 'signup')$$, '42501', null, 'anon can''t call email_rate_hit');
select throws_ok($$select public.account_exists('x@studental.test')$$, '42501', null, 'anon can''t call account_exists');
select tests.reset_role();

-- Per email address: per_email sign-up emails allowed, then refused.
select ok(bool_and(public.email_rate_hit('ip-' || i, 'mail-a', 'signup')), 'up to the sign-up limit for one email address')
from generate_series(1, :per_email) i;
select is(public.email_rate_hit('ip-new', 'mail-a', 'signup'), false, 'one more sign-up email to the same address is refused');

-- Forgot Password has its own count: still allowed after the sign-up limit, up to per_reset.
select ok(bool_and(public.email_rate_hit('ip-r' || i, 'mail-a', 'reset')), 'Forgot Password not blocked by sign-up emails, up to its limit')
from generate_series(1, :per_reset) i;
select is(public.email_rate_hit('ip-r-new', 'mail-a', 'reset'), false, 'one more Forgot Password email is refused');

-- Per visitor: per_ip allowed (each to a new address), then refused, whatever the purpose.
select ok(bool_and(public.email_rate_hit('ip-b', 'mail-b-' || i, 'signup')), 'up to the limit for one visitor')
from generate_series(1, :per_ip) i;
select is(public.email_rate_hit('ip-b', 'mail-b-new', 'reset'), false, 'one more from the same visitor is refused');

-- No visitor hash (off Vercel): only the email counts; an empty hash or unknown purpose is refused.
select is(public.email_rate_hit(null, 'mail-c', 'signup'), true, 'without a visitor hash only the email is counted');
select is(public.email_rate_hit('', 'mail-d', 'signup'), false, 'an empty visitor hash is refused');
select throws_ok($$select public.email_rate_hit(null, 'mail-e', 'other')$$, '22023', null, 'an unknown purpose is an error');

-- account_exists: any case, spaces around.
select tests.create_user('meredith@studental.test');
select is(public.account_exists('  Meredith@StuDental.test '), true, 'an existing email is found, case and spaces ignored');
select is(public.account_exists('nobody@studental.test'), false, 'an unknown email is not found');

select * from finish();
rollback;
