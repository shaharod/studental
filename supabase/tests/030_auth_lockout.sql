-- Login lockout rules. Thresholds are arbitrary test inputs passed as arguments,
-- exactly as the server passes them from the config.
begin;
select plan(8);

\set max_acct 3
\set max_ip 5
\set win 15
\set dur 15

-- 1. Below the limit: not locked.
select public.auth_record_attempt('A@test.local', '1.1.1.1', 'password', false) from generate_series(1, :max_acct - 1);
select is(public.auth_locked_until('a@test.local', '1.1.1.1', :max_acct, :max_ip, :win, :dur), null,
          'not locked below the account limit');

-- 2. Reaching the limit locks the account (email is case-insensitive).
select public.auth_record_attempt('a@test.local', '1.1.1.1', 'code', false);
select isnt(public.auth_locked_until('a@TEST.local', '9.9.9.9', :max_acct, :max_ip, :win, :dur), null,
            'locked at the account limit, from any IP');

-- 3. Another account on another IP is unaffected.
select is(public.auth_locked_until('b@test.local', '2.2.2.2', :max_acct, :max_ip, :win, :dur), null,
          'other accounts are not affected');

-- 4. A success resets the account counter.
select public.auth_record_attempt('c@test.local', '3.3.3.3', 'password', false) from generate_series(1, :max_acct - 1);
select public.auth_record_attempt('c@test.local', '3.3.3.3', 'password', true);
select public.auth_record_attempt('c@test.local', '3.3.3.3', 'password', false);
select is(public.auth_locked_until('c@test.local', '3.3.3.4', :max_acct, :max_ip, :win, :dur), null,
          'a successful login resets the account counter');

-- 5. Many failures from one IP across different accounts block that IP.
select public.auth_record_attempt('spray' || i || '@test.local', '4.4.4.4', 'password', false)
  from generate_series(1, :max_ip) i;
select isnt(public.auth_locked_until('fresh@test.local', '4.4.4.4', :max_acct, :max_ip, :win, :dur), null,
            'an IP with too many failures is blocked');

-- 6. Old failures (outside the window) don't count.
update private.auth_attempts set occurred_at = now() - make_interval(mins => :win + 1)
  where email_hash = private.email_hash('a@test.local');
select is(public.auth_locked_until('a@test.local', '9.9.9.9', :max_acct, :max_ip, :win, :dur), null,
          'failures older than the window are ignored');

-- 7. Browsers can't call these functions.
select tests.act_as_anon();
select throws_ok($$select public.auth_record_attempt('x@test.local', null, 'password', true)$$,
                 '42501', null, 'anon cannot call the lockout functions');
select tests.reset_role();

-- 8. A right password doesn't forgive wrong codes (only a right code does).
select public.auth_record_attempt('d@test.local', '5.5.5.5', 'code', false) from generate_series(1, :max_acct - 1);
select public.auth_record_attempt('d@test.local', '5.5.5.5', 'password', true);
select public.auth_record_attempt('d@test.local', '5.5.5.5', 'code', false);
select isnt(public.auth_locked_until('d@test.local', '5.5.5.6', :max_acct, :max_ip, :win, :dur), null,
            'wrong codes still count after a right password');

select * from finish();
rollback;
