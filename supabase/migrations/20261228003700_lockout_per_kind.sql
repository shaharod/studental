-- =============================================================================
-- Studental migration 37 (Revision 4, step 3, 2026-12-28): third security review, low findings.
--   * Lockout: wrong codes are forgiven only by a right CODE (before, any success did, so a password login could
--     reset the count of wrong Start Over / login codes). Wrong passwords: only by a right password. Both still
--     add up to one limit.
--   * Start Over codes: the one-a-minute wait is per login session again, plus at most
--     devices.startOverCodesPerHour emails per person per hour ('limit'), so another login can't block mine and
--     the inbox can't be flooded.
-- =============================================================================

create or replace function public.auth_locked_until(
  p_email text, p_ip text,
  p_max_per_account integer, p_max_per_ip integer,
  p_window_min integer, p_duration_min integer
) returns timestamptz
language plpgsql stable security definer set search_path = ''
as $$
declare
  v_hash         text := private.email_hash(p_email);
  v_window_start timestamptz := now() - make_interval(mins => p_window_min);
  v_count        integer;
  v_last_fail    timestamptz;
  v_until        timestamptz;
begin
  -- Wrong passwords since the last right password + wrong codes since the last right code, together.
  select count(*), max(a.occurred_at) into v_count, v_last_fail
  from private.auth_attempts a
  where a.email_hash = v_hash and not a.success and a.occurred_at > greatest(v_window_start, coalesce(
    (select max(s.occurred_at) from private.auth_attempts s
     where s.email_hash = v_hash and s.kind = a.kind and s.success), '-infinity'));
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

create or replace function public.start_over_code_save(p_session uuid, p_user uuid, p_code_hash text, p_valid_min int, p_resend_sec int)
returns text
language plpgsql security definer set search_path = ''
as $$
begin
  perform pg_advisory_xact_lock(hashtextextended('studental.start_over_code:' || p_user::text, 0));
  if exists (select 1 from private.start_over_codes
             where session_id = p_session and sent_at > now() - make_interval(secs => p_resend_sec)) then
    return 'wait';
  end if;
  if (select count(*) from private.start_over_codes where user_id = p_user and sent_at > now() - interval '1 hour')
     >= private.setting_int('devices.startOverCodesPerHour') then
    return 'limit';
  end if;
  insert into private.start_over_codes (session_id, user_id, code_hash, sent_at, expires_at, tries, verified_at)
  values (p_session, p_user, p_code_hash, now(), now() + make_interval(mins => p_valid_min), 0, null)
  on conflict (session_id) do update
    set code_hash = excluded.code_hash, sent_at = excluded.sent_at, expires_at = excluded.expires_at,
        tries = 0, verified_at = null;
  delete from private.start_over_codes where expires_at < now() - interval '1 day';
  return 'sent';
end $$;
