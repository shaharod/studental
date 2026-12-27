-- L6 M2 (migration 30): the limit on emails strangers can make the app send.
-- Limits come from app_settings, never literals.
begin;
select plan(7);

select private.setting_int('rateLimit.email.perEmailMax') as per_email \gset
select private.setting_int('rateLimit.email.perIpMax') as per_ip \gset

-- Nobody but the server may call it.
select tests.act_as_anon();
select throws_ok($$select public.email_rate_hit('ip-a', 'mail-a')$$, '42501', null, 'anon can''t call it');
select tests.reset_role();

-- Per email address: per_email allowed, then refused.
select ok(bool_and(public.email_rate_hit('ip-' || i, 'mail-a')), 'up to the limit for one email address')
from generate_series(1, :per_email) i;
select is(public.email_rate_hit('ip-new', 'mail-a'), false, 'one more to the same email is refused');

-- Per visitor: per_ip allowed (each to a new address), then refused.
select ok(bool_and(public.email_rate_hit('ip-b', 'mail-b-' || i)), 'up to the limit for one visitor')
from generate_series(1, :per_ip) i;
select is(public.email_rate_hit('ip-b', 'mail-b-new'), false, 'one more from the same visitor is refused');

-- No visitor hash (off Vercel): only the email counts; an empty hash is refused.
select is(public.email_rate_hit(null, 'mail-c'), true, 'without a visitor hash only the email is counted');
select is(public.email_rate_hit('', 'mail-d'), false, 'an empty visitor hash is refused');

select * from finish();
rollback;
