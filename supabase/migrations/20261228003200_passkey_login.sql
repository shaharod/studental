-- =============================================================================
-- Revision 4 step 2: passkey login + the emailed login code. The authenticator-app 2FA is gone.
--
-- "Fully logged in" is now a claim in the login token: sd_ok = true. A custom access-token hook
-- (below; switched on in supabase/config.jsonc → auth.hook.custom_access_token) adds it when:
--   * this login session is in private.verified_sessions (the server puts it there after a right
--     emailed code, a password login from a trusted browser, a login with an APPROVED passkey,
--     or a local sign-up), or
--   * the login came from an email link (sign-up confirmation, password reset, email change):
--     opening the link already proves the email, like the code does.
-- A password alone gives a "half" session without sd_ok: every RLS policy (private.session_ok)
-- refuses it, and the app keeps it on the code page.
--
-- Why approved passkeys: Supabase can be reached directly, so someone with only the password
-- could register their own passkey there. Only passkeys added through the app from a full
-- session are approved (private.approved_passkeys); a login with any other passkey gets no sd_ok.
--
-- All functions here are for the server's admin client only (service role).
-- =============================================================================

-- -----------------------------------------------------------------------------
-- Tables (private: not reachable through the API at all).
-- -----------------------------------------------------------------------------
create table private.verified_sessions (
  session_id uuid primary key,
  user_id    uuid not null references auth.users (id) on delete cascade,
  how        text not null check (how in ('code', 'trusted', 'passkey', 'signup')),
  created_at timestamptz not null default now()
);
create index verified_sessions_user_idx on private.verified_sessions (user_id);

-- A browser that passed the code: the hash of its sd_device cookie (audit.deviceCookie).
create table private.trusted_browsers (
  user_id      uuid not null references auth.users (id) on delete cascade,
  browser_hash text not null check (char_length(browser_hash) = 64),
  verified_at  timestamptz not null default now(),
  primary key (user_id, browser_hash)
);

-- One waiting code per half session. Only the code's hash is kept.
create table private.login_codes (
  session_id uuid primary key,
  user_id    uuid not null references auth.users (id) on delete cascade,
  code_hash  text not null check (char_length(code_hash) = 64),
  sent_at    timestamptz not null default now(),
  expires_at timestamptz not null,
  tries      int not null default 0
);
create index login_codes_user_idx on private.login_codes (user_id);

-- Passkeys added through the app. credential_id = the passkey's id as the browser gives it
-- (base64url), passkey_id = Supabase's id for it (for rename / delete).
create table private.approved_passkeys (
  passkey_id    uuid primary key,
  user_id       uuid not null references auth.users (id) on delete cascade,
  credential_id text not null unique check (char_length(credential_id) between 16 and 1400),
  created_at    timestamptz not null default now()
);
create index approved_passkeys_user_idx on private.approved_passkeys (user_id);

-- No policies: no client access (only the functions below).
alter table private.verified_sessions enable row level security;
alter table private.trusted_browsers  enable row level security;
alter table private.login_codes       enable row level security;
alter table private.approved_passkeys enable row level security;

-- The lockout now counts wrong codes; the authenticator code is gone.
delete from private.auth_attempts where kind = 'totp';
alter table private.auth_attempts drop constraint auth_attempts_kind_check;
alter table private.auth_attempts add constraint auth_attempts_kind_check check (kind in ('password', 'code'));

-- -----------------------------------------------------------------------------
-- The gate every RLS policy uses: logged in AND fully (sd_ok), and not a removed device's
-- session (migration 31). The 2FA setting is gone.
-- -----------------------------------------------------------------------------
create or replace function private.session_ok() returns boolean
language sql stable security definer set search_path = ''
as $$
  select auth.uid() is not null
     and coalesce((auth.jwt() ->> 'sd_ok')::boolean, false)
     and not private.session_revoked()
$$;

delete from private.app_settings where key = 'auth.requireMfa';

-- One gate in front of EVERY API request (PostgREST's pre-request hook): a logged-in token that
-- isn't fully logged in (a half login, or a removed device's session) gets nothing, not even the
-- functions that only look at auth.uid(). Visitors (anon: the booking page) and the server's
-- admin client pass as before.
create function public.sd_pre_request() returns void
language plpgsql stable security definer set search_path = ''
as $$
begin
  if coalesce(auth.jwt() ->> 'role', '') = 'authenticated' and not private.session_ok() then
    -- A removed device's session (fully logged in, then revoked) may still ask this_device(),
    -- which answers only 'removed', so our app wipes its names there and logs out.
    if coalesce((auth.jwt() ->> 'sd_ok')::boolean, false) and private.session_revoked()
       and current_setting('request.path', true) = '/rpc/this_device' then
      return;
    end if;
    raise exception 'not fully logged in' using errcode = '42501', hint = 'enter the emailed login code';
  end if;
end $$;
revoke all on function public.sd_pre_request() from public;
grant execute on function public.sd_pre_request() to anon, authenticated, service_role;

alter role authenticator set pgrst.db_pre_request = 'public.sd_pre_request';
notify pgrst, 'reload config';

-- -----------------------------------------------------------------------------
-- The access-token hook: Supabase Auth calls it every time it makes a login token.
-- -----------------------------------------------------------------------------
create function public.sd_access_token_hook(event jsonb) returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
declare
  v_claims  jsonb := coalesce(event -> 'claims', '{}'::jsonb);
  v_session uuid;
  v_ok      boolean := false;
begin
  begin
    v_session := nullif(v_claims ->> 'session_id', '')::uuid;
  exception when invalid_text_representation then
    v_session := null;
  end;
  if v_session is not null then
    v_ok := exists (
      select 1 from private.verified_sessions s
       where s.session_id = v_session and s.user_id = (event ->> 'user_id')::uuid
    );
  end if;
  if not v_ok and jsonb_typeof(v_claims -> 'amr') = 'array' then
    v_ok := exists (
      select 1 from jsonb_array_elements(v_claims -> 'amr') e
       where e ->> 'method' in ('otp', 'recovery', 'magiclink', 'email_change', 'invite')
    );
  end if;
  return jsonb_set(event, '{claims}', v_claims || jsonb_build_object('sd_ok', v_ok));
end $$;

revoke all on function public.sd_access_token_hook(jsonb) from public, anon, authenticated;
grant execute on function public.sd_access_token_hook(jsonb) to supabase_auth_admin;

-- -----------------------------------------------------------------------------
-- Server-only functions (admin client). Limits come from the config as arguments.
-- -----------------------------------------------------------------------------

-- The session is now fully logged in. how = 'code' also trusts this browser for trustDays.
create function public.login_mark_verified(
  p_session uuid, p_user uuid, p_how text, p_browser_hash text default null
) returns void
language plpgsql security definer set search_path = ''
as $$
begin
  insert into private.verified_sessions (session_id, user_id, how)
  values (p_session, p_user, p_how)
  on conflict (session_id) do nothing;
  delete from private.login_codes where session_id = p_session;
  if p_how = 'code' and p_browser_hash is not null then
    insert into private.trusted_browsers (user_id, browser_hash) values (p_user, p_browser_hash)
    on conflict (user_id, browser_hash) do update set verified_at = now();
  end if;
  -- Old rows: sessions end on their own (idle logout, 14 days); keep a year at most.
  delete from private.verified_sessions where created_at < now() - interval '400 days';
end $$;

-- Did this browser pass the code within the last p_days days?
create function public.login_browser_trusted(p_user uuid, p_browser_hash text, p_days int) returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from private.trusted_browsers
     where user_id = p_user and browser_hash = p_browser_hash
       and verified_at > now() - make_interval(days => p_days)
  )
$$;

-- A new code for this half session. Refused ('wait') within p_resend_sec of the last one.
-- Returns 'sent' or 'wait'.
create function public.login_code_save(
  p_session uuid, p_user uuid, p_code_hash text, p_valid_min int, p_resend_sec int
) returns text
language plpgsql security definer set search_path = ''
as $$
declare
  v_last timestamptz;
begin
  select sent_at into v_last from private.login_codes where session_id = p_session for update;
  if v_last is not null and v_last > now() - make_interval(secs => p_resend_sec) then
    return 'wait';
  end if;
  insert into private.login_codes (session_id, user_id, code_hash, sent_at, expires_at, tries)
  values (p_session, p_user, p_code_hash, now(), now() + make_interval(mins => p_valid_min), 0)
  on conflict (session_id) do update
    set code_hash = excluded.code_hash, sent_at = excluded.sent_at,
        expires_at = excluded.expires_at, tries = 0;
  delete from private.login_codes where expires_at < now() - interval '1 day';
  return 'sent';
end $$;

-- Check a typed code. Returns 'ok' (the code is used up), 'wrong', 'used_up' (too many wrong
-- tries: a new code is needed), 'expired' or 'none'.
create function public.login_code_check(p_session uuid, p_code_hash text, p_max_tries int) returns text
language plpgsql security definer set search_path = ''
as $$
declare
  v private.login_codes%rowtype;
begin
  select * into v from private.login_codes where session_id = p_session for update;
  if not found then return 'none'; end if;
  if v.expires_at <= now() then return 'expired'; end if;
  if v.tries >= p_max_tries then return 'used_up'; end if;
  if v.code_hash = p_code_hash then
    delete from private.login_codes where session_id = p_session;
    return 'ok';
  end if;
  update private.login_codes set tries = tries + 1 where session_id = p_session;
  return case when v.tries + 1 >= p_max_tries then 'used_up' else 'wrong' end;
end $$;

-- For the code page: is a code waiting, and when may a new one be sent?
create function public.login_code_status(p_session uuid, p_max_tries int, p_resend_sec int)
returns table (waiting boolean, resend_in_sec int)
language sql stable security definer set search_path = ''
as $$
  select coalesce(bool_or(expires_at > now() and tries < p_max_tries), false),
         coalesce(max(greatest(0, ceil(extract(epoch from (sent_at + make_interval(secs => p_resend_sec) - now()))))::int), 0)
    from private.login_codes where session_id = p_session
$$;

-- The half session gave up ("Use a different account") or was logged out.
create function public.login_code_forget(p_session uuid) returns void
language sql security definer set search_path = ''
as $$ delete from private.login_codes where session_id = p_session $$;

-- A passkey was added through the app from a full session. Refused past p_max per person.
create function public.passkey_approve(p_user uuid, p_passkey uuid, p_credential text, p_max int) returns boolean
language plpgsql security definer set search_path = ''
as $$
begin
  if (select count(*) from private.approved_passkeys where user_id = p_user) >= p_max then
    return false;
  end if;
  insert into private.approved_passkeys (passkey_id, user_id, credential_id)
  values (p_passkey, p_user, p_credential)
  on conflict (passkey_id) do nothing;
  return true;
end $$;

-- Is this credential an approved passkey of this person? Returns its passkey id, or null.
create function public.passkey_approved_id(p_user uuid, p_credential text) returns uuid
language sql stable security definer set search_path = ''
as $$
  select passkey_id from private.approved_passkeys where user_id = p_user and credential_id = p_credential
$$;

-- My approved passkey ids (the list hides and removes any other).
create function public.passkey_approved_ids(p_user uuid) returns setof uuid
language sql stable security definer set search_path = ''
as $$ select passkey_id from private.approved_passkeys where user_id = p_user $$;

create function public.passkey_forget(p_user uuid, p_passkey uuid) returns void
language sql security definer set search_path = ''
as $$ delete from private.approved_passkeys where user_id = p_user and passkey_id = p_passkey $$;

do $$
declare
  f text;
begin
  foreach f in array array[
    'public.login_mark_verified(uuid, uuid, text, text)',
    'public.login_browser_trusted(uuid, text, int)',
    'public.login_code_save(uuid, uuid, text, int, int)',
    'public.login_code_check(uuid, text, int)',
    'public.login_code_status(uuid, int, int)',
    'public.login_code_forget(uuid)',
    'public.passkey_approve(uuid, uuid, text, int)',
    'public.passkey_approved_id(uuid, text)',
    'public.passkey_approved_ids(uuid)',
    'public.passkey_forget(uuid, uuid)'
  ] loop
    execute format('revoke all on function %s from public, anon, authenticated', f);
    execute format('grant execute on function %s to service_role', f);
  end loop;
end $$;
