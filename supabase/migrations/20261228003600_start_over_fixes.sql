-- =============================================================================
-- Studental migration 36 (Revision 4, step 3, 2026-12-28): second security review fixes.
--   * A device's first session is remembered from the start (register_first_device, start_over), so it is
--     logged out with the device later.
--   * Start Over codes: at most one email per devices-resend interval per PERSON (not per session).
--   * A passkey login counts for Start Over only if it is recent (devices.startOverPasskeyMin).
-- =============================================================================

create or replace function public.register_first_device(
  p_public_key text, p_name text, p_wrapped text, p_proof text, p_box text default null, p_tag text default null
) returns uuid
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_me   uuid := auth.uid();
  v_name text;
  v_id   uuid;
begin
  perform private.require_member();
  perform private.assert_public_key(p_public_key);
  perform private.assert_wrapped(p_wrapped);
  perform private.assert_seals(p_box, p_tag);
  v_name := private.clean_device_name(p_name);
  perform private.lock_my_keys();
  if exists (select 1 from public.user_devices where user_id = v_me) then
    raise exception 'you already have a device: ask it to approve this one' using errcode = 'unique_violation';
  end if;
  if exists (select 1 from public.removed_devices where user_id = v_me and public_key = p_public_key) then
    raise exception 'this device was removed' using errcode = 'insufficient_privilege';
  end if;
  delete from public.patient_details where owner_user_id = v_me;
  insert into public.user_keys (user_id, key_version, proof_hash) values (v_me, 1, private.proof_hash(p_proof))
  on conflict (user_id) do update set key_version = 1, proof_hash = excluded.proof_hash;
  insert into public.user_devices (user_id, public_key, name, wrapped_key, key_version, session_id, session_ids, secret_box, wrapped_tag)
  values (v_me, p_public_key, v_name, p_wrapped, 1, private.my_session_id(), array_remove(array[private.my_session_id()], null), p_box, p_tag)
  returning id into v_id;
  perform private.write_audit('device_add', 'device', v_id::text, null, jsonb_build_object('first', true));
  return v_id;
end $$;

create or replace function public.start_over(
  p_public_key text, p_name text, p_new_version integer, p_wrapped text, p_proof text, p_box text, p_tag text
) returns uuid
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_me   uuid := auth.uid();
  v_name text;
  v_id   uuid;
  v_n    integer := 0;
  v_step text;
  r      record;
begin
  perform private.require_member();
  perform private.assert_public_key(p_public_key);
  perform private.assert_wrapped(p_wrapped);
  perform private.assert_box(p_box);
  perform private.assert_tag(p_tag);
  v_name := private.clean_device_name(p_name);
  perform private.lock_my_keys();
  v_step := private.start_over_step();
  if v_step = 'passkey' then
    raise exception 'start over needs a passkey login' using errcode = 'insufficient_privilege';
  elsif v_step = 'code' then
    raise exception 'start over needs the emailed code' using errcode = 'insufficient_privilege';
  end if;
  if exists (select 1 from public.user_devices where public_key = p_public_key) then
    raise exception 'this device is already added' using errcode = 'unique_violation';
  end if;
  if exists (select 1 from public.removed_devices where user_id = v_me and public_key = p_public_key) then
    raise exception 'this device was removed' using errcode = 'insufficient_privilege';
  end if;
  if not exists (select 1 from public.user_devices where user_id = v_me) then
    raise exception 'no devices: set this device up as the first one' using errcode = 'object_not_in_prerequisite_state';
  end if;
  if p_new_version is distinct from private.my_key_version() + 1 then
    raise exception 'key changed' using errcode = 'object_not_in_prerequisite_state';
  end if;

  for r in delete from public.user_devices d where d.user_id = v_me returning d.public_key, d.session_id, d.session_ids loop
    perform private.revoke_device_sessions(array_append(r.session_ids, r.session_id));
    insert into public.removed_devices (user_id, public_key) values (v_me, r.public_key)
    on conflict (user_id, public_key) do update set removed_at = now();
    v_n := v_n + 1;
  end loop;
  delete from public.patient_details where owner_user_id = v_me;
  delete from public.device_requests where user_id = v_me;
  delete from private.start_over_codes where user_id = v_me;
  update public.user_keys set key_version = p_new_version, proof_hash = private.proof_hash(p_proof) where user_id = v_me;
  insert into public.user_devices (user_id, public_key, name, wrapped_key, key_version, session_id, session_ids, secret_box, wrapped_tag)
  values (v_me, p_public_key, v_name, p_wrapped, p_new_version, private.my_session_id(),
          array_remove(array[private.my_session_id()], null), p_box, p_tag)
  returning id into v_id;
  insert into public.schedule_notices (recipient_id, actor_id, action_id, kind, device_name)
  values (v_me, v_me, gen_random_uuid(), 'start_over', v_name);
  perform private.write_audit('device_start_over', 'device', v_id::text, null, jsonb_build_object('removed', v_n));
  return v_id;
end $$;

create or replace function public.start_over_code_save(p_session uuid, p_user uuid, p_code_hash text, p_valid_min int, p_resend_sec int)
returns text
language plpgsql security definer set search_path = ''
as $$
begin
  perform pg_advisory_xact_lock(hashtextextended('studental.start_over_code:' || p_user::text, 0));
  if exists (select 1 from private.start_over_codes
             where user_id = p_user and sent_at > now() - make_interval(secs => p_resend_sec)) then
    return 'wait';
  end if;
  insert into private.start_over_codes (session_id, user_id, code_hash, sent_at, expires_at, tries, verified_at)
  values (p_session, p_user, p_code_hash, now(), now() + make_interval(mins => p_valid_min), 0, null)
  on conflict (session_id) do update
    set code_hash = excluded.code_hash, sent_at = excluded.sent_at, expires_at = excluded.expires_at,
        tries = 0, verified_at = null;
  delete from private.start_over_codes where expires_at < now() - interval '1 day';
  return 'sent';
end $$;

create or replace function private.start_over_step() returns text
language sql stable security definer set search_path = ''
as $$
  select case
    when exists (select 1 from private.approved_passkeys a where a.user_id = auth.uid()) then
      case when exists (select 1 from private.verified_sessions v
                        where v.session_id = private.my_session_id() and v.user_id = auth.uid() and v.how = 'passkey'
                          and v.created_at > now() - make_interval(mins => private.setting_int('devices.startOverPasskeyMin')))
           then 'ready' else 'passkey' end
    when exists (select 1 from private.start_over_codes c
                 where c.session_id = private.my_session_id() and c.user_id = auth.uid()
                   and c.verified_at is not null and c.expires_at > now())
      then 'ready'
    else 'code'
  end
$$;
