-- =============================================================================
-- Studental migration 29 (M5 / L4, 2026-12-23): account events in the audit log + retention.
--
-- The Data Security Regulations (medium level) ask for a log of who got in, when, from where,
-- and whether it worked. This adds:
--   * private.write_audit_as(): like write_audit(), but the server names the person (a failed
--     login has no logged-in user; the server checks the password before there is a session).
--   * public.audit_auth_event(): the ONE way the server records account events (login, failed
--     login, logout of all devices, password/email change, export, account deletion, sign-up).
--     Service role only, fixed list of events. For a login it also says whether it comes from
--     a new device (a random browser id, hashed): logged in before, never from this browser.
--   * Retention: rows older than audit.keepMonths are removed by private.purge_audit(), and
--     only there. The append-only trigger still refuses every other update/delete/truncate,
--     and refuses fresh rows even inside the purge. Old login attempts (auth_attempts) go too.
--     There is no cron (free plan): the purge runs from audit_auth_event, at most once every
--     audit.purgeEveryHours.
--
-- Partner link / unlink were already logged (action join / leave, entity partner).
-- Account deletion: rows keep only the user's uuid (no link to auth.users), hashes and the IP;
-- once the account is gone the uuid points to no one. The rows leave with the normal retention.
-- Never put names, emails, phones or patient data in the metadata.
-- =============================================================================

create index audit_log_actor_time on public.audit_log (actor_user_id, occurred_at desc);

-- -----------------------------------------------------------------------------
-- 1. Append-only, except the controlled purge of OLD rows.
-- -----------------------------------------------------------------------------
create or replace function private.audit_log_is_append_only() returns trigger
language plpgsql set search_path = ''
as $$
begin
  if tg_op = 'DELETE' and tg_level = 'ROW' then
    if coalesce(current_setting('studental.audit_purge', true), '') = 'on'
       and old.occurred_at < now() - make_interval(months => private.setting_int('audit.keepMonths')) then
      return old;
    end if;
  end if;
  raise exception 'audit_log is append-only' using errcode = 'insufficient_privilege';
end $$;

-- -----------------------------------------------------------------------------
-- 2. Writing a row for a named person (server only).
-- -----------------------------------------------------------------------------
create function private.write_audit_as(
  p_actor uuid, p_action text, p_entity text, p_entity_id text,
  p_workspace_id uuid default null, p_metadata jsonb default '{}'::jsonb
) returns void
language sql security definer set search_path = ''
as $$
  insert into public.audit_log (actor_user_id, workspace_id, action, entity, entity_id, metadata)
  values (p_actor, p_workspace_id, p_action, p_entity, p_entity_id, coalesce(p_metadata, '{}'::jsonb))
$$;

-- -----------------------------------------------------------------------------
-- 3. Retention.
-- -----------------------------------------------------------------------------
create table private.audit_purge_state (
  id       boolean primary key default true check (id),  -- one row only
  last_run timestamptz not null
);
alter table private.audit_purge_state enable row level security;  -- no policies: no client access

-- Removes audit rows and login attempts older than audit.keepMonths. Returns the number of
-- audit rows removed. Without p_force it does nothing if it ran in the last purgeEveryHours.
create function private.purge_audit(p_force boolean default false) returns integer
language plpgsql security definer set search_path = ''
as $$
declare
  v_cut   timestamptz := now() - make_interval(months => private.setting_int('audit.keepMonths'));
  v_audit integer;
  v_tries integer;
begin
  -- Two purges at once: the second one simply skips.
  if not pg_try_advisory_xact_lock(hashtext('studental.purge_audit')) then
    return 0;
  end if;
  if not p_force and exists (
    select 1 from private.audit_purge_state
    where last_run > now() - make_interval(hours => private.setting_int('audit.purgeEveryHours'))
  ) then
    return 0;
  end if;
  insert into private.audit_purge_state (id, last_run) values (true, now())
  on conflict (id) do update set last_run = excluded.last_run;

  perform set_config('studental.audit_purge', 'on', true);
  delete from public.audit_log where occurred_at < v_cut;
  get diagnostics v_audit = row_count;
  perform set_config('studental.audit_purge', 'off', true);

  delete from private.auth_attempts where occurred_at < v_cut;
  get diagnostics v_tries = row_count;

  if v_audit + v_tries > 0 then
    perform private.write_audit_as(null, 'purge', 'audit_log', null, null,
      jsonb_build_object('audit_rows', v_audit, 'login_attempts', v_tries));
  end if;
  return v_audit;
end $$;

-- -----------------------------------------------------------------------------
-- 4. Account events (server only).
--   p_user_id: who (null for a failed login with an unknown or wrong password).
--   p_metadata: written by the server: ip, device (sha-256 of the browser id), ua, step,
--               reason, email_hash (failed logins). Never a name, email or phone.
-- Returns {"new_device": true|false} for a login with a device, else {"new_device": null}.
-- -----------------------------------------------------------------------------
create function public.audit_auth_event(
  p_action text, p_user_id uuid default null, p_metadata jsonb default '{}'::jsonb
) returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  v_meta   jsonb := coalesce(p_metadata, '{}'::jsonb);
  v_device text := v_meta ->> 'device';
  v_new    boolean;
begin
  if p_action is null or p_action not in (
    'sign_up', 'login', 'login_failed', 'logout_all', 'password_change',
    'password_reset_request', 'email_change', 'export', 'account_delete'
  ) then
    raise exception 'unknown audit event %', p_action using errcode = '22023';
  end if;
  if jsonb_typeof(v_meta) <> 'object' then
    raise exception 'audit metadata must be an object' using errcode = '22023';
  end if;

  if p_action = 'login' and p_user_id is not null and v_device is not null then
    -- New device = this person logged in before, but never from this browser. The very first
    -- login ever is not "new" (no new-login email right after sign-up).
    v_new := exists (
      select 1 from public.audit_log where actor_user_id = p_user_id and action = 'login'
    ) and not exists (
      select 1 from public.audit_log
      where actor_user_id = p_user_id and action in ('login', 'sign_up')
        and metadata ->> 'device' = v_device
    );
    v_meta := v_meta || jsonb_build_object('new_device', v_new);
  end if;

  perform private.write_audit_as(p_user_id, p_action, 'account', p_user_id::text, null, v_meta);
  perform private.purge_audit();
  return jsonb_build_object('new_device', v_new);
end $$;

-- -----------------------------------------------------------------------------
-- 5. Who may call what.
-- -----------------------------------------------------------------------------
revoke execute on function private.write_audit_as(uuid, text, text, text, uuid, jsonb),
  private.purge_audit(boolean) from public, anon, authenticated;
revoke execute on function public.audit_auth_event(text, uuid, jsonb) from public, anon, authenticated;
grant execute on function public.audit_auth_event(text, uuid, jsonb) to service_role;
