-- =============================================================================
-- Studental migration 2: login lockout
-- Failed password and 2FA attempts are recorded here. The server checks this
-- before every attempt and refuses while an account or IP address is locked.
-- Only the server (service_role) can call these functions; browsers never can.
-- Thresholds are passed in by the server from the central config.
-- =============================================================================

create extension if not exists pgcrypto with schema extensions;

create table private.auth_attempts (
  id          bigint generated always as identity primary key,
  occurred_at timestamptz not null default now(),
  email_hash  text not null,            -- sha256 of the lower-cased email, never the email itself
  ip          text,
  kind        text not null check (kind in ('password', 'totp')),
  success     boolean not null
);
alter table private.auth_attempts enable row level security;  -- no policies: no client access
create index auth_attempts_email_time on private.auth_attempts (email_hash, occurred_at desc);
create index auth_attempts_ip_time on private.auth_attempts (ip, occurred_at desc);

create function private.email_hash(p_email text) returns text
language sql immutable set search_path = ''
as $$ select encode(extensions.digest(lower(trim(p_email)), 'sha256'), 'hex') $$;

-- Returns when the lock ends, or null if not locked.
--   Account: p_max_per_account failures since the last success, within the window.
--   IP:      p_max_per_ip failures from that IP within the window (any account).
create function public.auth_locked_until(
  p_email text, p_ip text,
  p_max_per_account integer, p_max_per_ip integer,
  p_window_min integer, p_duration_min integer
) returns timestamptz
language plpgsql stable security definer set search_path = ''
as $$
declare
  v_hash         text := private.email_hash(p_email);
  v_window_start timestamptz := now() - make_interval(mins => p_window_min);
  v_last_success timestamptz;
  v_count        integer;
  v_last_fail    timestamptz;
  v_until        timestamptz;
begin
  select max(occurred_at) into v_last_success
  from private.auth_attempts where email_hash = v_hash and success;

  select count(*), max(occurred_at) into v_count, v_last_fail
  from private.auth_attempts
  where email_hash = v_hash and not success
    and occurred_at > greatest(v_window_start, coalesce(v_last_success, '-infinity'));

  if v_count >= p_max_per_account then
    v_until := v_last_fail + make_interval(mins => p_duration_min);
  end if;

  if p_ip is not null then
    select count(*), max(occurred_at) into v_count, v_last_fail
    from private.auth_attempts
    where ip = p_ip and not success and occurred_at > v_window_start;

    if v_count >= p_max_per_ip then
      v_until := greatest(v_until, v_last_fail + make_interval(mins => p_duration_min));
    end if;
  end if;

  return case when v_until > now() then v_until end;
end $$;

create function public.auth_record_attempt(
  p_email text, p_ip text, p_kind text, p_success boolean
) returns void
language sql security definer set search_path = ''
as $$
  insert into private.auth_attempts (email_hash, ip, kind, success)
  values (private.email_hash(p_email), p_ip, p_kind, p_success)
$$;

revoke execute on function public.auth_locked_until(text, text, integer, integer, integer, integer),
  public.auth_record_attempt(text, text, text, boolean) from public, anon, authenticated;
grant execute on function public.auth_locked_until(text, text, integer, integer, integer, integer),
  public.auth_record_attempt(text, text, text, boolean) to service_role;
