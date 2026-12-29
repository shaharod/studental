-- =============================================================================
-- Studental migration 38 (Revision 4, step 3, 2026-12-28): the hourly Start Over email limit counts EMAILS.
-- start_over_codes has one row per login session (a resend updates it), so counting its rows counted sessions.
-- Every send is now recorded here and counted (kept one day).
-- Note: someone with a full login can use up the hour's emails and delay a real Start Over by up to an hour.
-- =============================================================================

create table private.start_over_code_sends (
  user_id uuid not null references auth.users (id) on delete cascade,
  sent_at timestamptz not null default now()
);
create index start_over_code_sends_user_idx on private.start_over_code_sends (user_id, sent_at);
alter table private.start_over_code_sends enable row level security;
revoke all on private.start_over_code_sends from public, anon, authenticated;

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
  if (select count(*) from private.start_over_code_sends where user_id = p_user and sent_at > now() - interval '1 hour')
     >= private.setting_int('devices.startOverCodesPerHour') then
    return 'limit';
  end if;
  insert into private.start_over_code_sends (user_id) values (p_user);
  insert into private.start_over_codes (session_id, user_id, code_hash, sent_at, expires_at, tries, verified_at)
  values (p_session, p_user, p_code_hash, now(), now() + make_interval(mins => p_valid_min), 0, null)
  on conflict (session_id) do update
    set code_hash = excluded.code_hash, sent_at = excluded.sent_at, expires_at = excluded.expires_at,
        tries = 0, verified_at = null;
  delete from private.start_over_codes where expires_at < now() - interval '1 day';
  delete from private.start_over_code_sends where sent_at < now() - interval '1 day';
  return 'sent';
end $$;
