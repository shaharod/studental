-- =============================================================================
-- Studental migration 40 (Revision 4, step 3, 2026-12-29): Start Over resets the second-device banner
-- (user's decision): both "Remind Me Next Time" and "Never Show Again" are cleared, like every other
-- setting Start Over resets. The account has one device again, so the banner shows right away.
-- Only the update of user_keys changes from migration 36.
-- =============================================================================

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
  update public.user_keys set key_version = p_new_version, proof_hash = private.proof_hash(p_proof), nudge_snoozed_until = null,
      nudge_off = false
  where user_id = v_me;
  insert into public.user_devices (user_id, public_key, name, wrapped_key, key_version, session_id, session_ids, secret_box, wrapped_tag)
  values (v_me, p_public_key, v_name, p_wrapped, p_new_version, private.my_session_id(),
          array_remove(array[private.my_session_id()], null), p_box, p_tag)
  returning id into v_id;
  insert into public.schedule_notices (recipient_id, actor_id, action_id, kind, device_name)
  values (v_me, v_me, gen_random_uuid(), 'start_over', v_name);
  perform private.write_audit('device_start_over', 'device', v_id::text, null, jsonb_build_object('removed', v_n));
  return v_id;
end $$;
