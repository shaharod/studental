-- =============================================================================
-- Studental migration 34 (Revision 4, step 3, 2026-12-28): fixes from the step 3 security review.
--
--   * No "trust on first use" for devices from step 1 (a database-only attacker could fake a step-1 device): every
--     device and every locked name is wiped ONCE (test accounts only, the user's OK); each account's next device
--     sets itself up as a first device, with seals from the start. seal_devices is dropped.
--   * Seals are required from now on (an old app calling without them can't strip them).
--   * Every login session a device used is kept, and all of them are logged out when it's removed (before, only
--     the last one, so a lost device with an older session kept calendar access).
-- =============================================================================

-- 1. Wipe once.
delete from public.patient_details;
delete from public.device_requests;
delete from public.user_devices;
delete from public.user_keys;
delete from public.removed_devices;

drop function public.seal_devices(jsonb, integer, text);

-- 2. Seals required.
create or replace function private.assert_seals(p_box text, p_tag text) returns void
language plpgsql stable security definer set search_path = ''
as $$
begin
  perform private.assert_box(p_box);
  perform private.assert_tag(p_tag);
end $$;

create or replace function public.request_device_approval(p_public_key text, p_name text, p_code_seal text default null)
returns table (request_id uuid, expires_at timestamptz)
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_me   uuid := auth.uid();
  v_name text;
begin
  perform private.require_member();
  perform private.assert_public_key(p_public_key);
  perform private.assert_tag(p_code_seal);
  v_name := private.clean_device_name(p_name);
  perform private.lock_my_keys();
  perform private.drop_expired_requests();
  if not exists (select 1 from public.user_devices where user_id = v_me) then
    raise exception 'no device to approve this one: set this device up first' using errcode = 'object_not_in_prerequisite_state';
  end if;
  if exists (select 1 from public.user_devices where public_key = p_public_key) then
    raise exception 'this device is already added' using errcode = 'unique_violation';
  end if;
  if exists (select 1 from public.removed_devices where user_id = v_me and public_key = p_public_key) then
    raise exception 'this device was removed' using errcode = 'insufficient_privilege';
  end if;
  delete from public.device_requests r where r.user_id = v_me and r.public_key = p_public_key;
  if (select count(*) from public.device_requests r where r.user_id = v_me)
     >= private.setting_int('devices.maxOpenRequests') then
    raise exception 'too many open requests' using errcode = 'program_limit_exceeded';
  end if;
  return query
  insert into public.device_requests (user_id, public_key, name, expires_at, code_seal)
  values (v_me, p_public_key, v_name, now() + make_interval(mins => private.setting_int('devices.requestMin')), p_code_seal)
  returning id, device_requests.expires_at;
end $$;

-- 3. Every session of a device.
alter table public.user_devices add column session_ids uuid[] not null default '{}';

-- Logs out every session this device used (refused from now on; refresh tokens deleted where allowed).
create function private.revoke_device_sessions(p_sessions uuid[]) returns void
language plpgsql volatile security definer set search_path = ''
as $$
declare v uuid;
begin
  foreach v in array coalesce(p_sessions, '{}') loop
    perform private.revoke_device_session(v);
  end loop;
end $$;
revoke execute on function private.revoke_device_sessions(uuid[]) from public, anon, authenticated;

-- this_device (migration 33) + remembers every session the device used (the newest few).
create or replace function public.this_device(p_public_key text)
returns table (kind text, device_id uuid, key_version integer, wrapped text, secret_box text, wrapped_tag text)
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v       public.user_devices;
  v_sess  uuid := private.my_session_id();
begin
  if auth.uid() is not null and private.session_revoked() then
    return query select 'removed'::text, null::uuid, null::integer, null::text, null::text, null::text;
    return;
  end if;
  perform private.require_member();
  perform private.assert_public_key(p_public_key);
  update public.user_devices d
  set last_seen_at = now(),
      session_id = coalesce(v_sess, d.session_id),
      session_ids = case
        when v_sess is null or v_sess = any (d.session_ids) then d.session_ids
        else (array_append(d.session_ids, v_sess))[greatest(1, cardinality(d.session_ids) + 2 - private.setting_int('devices.sessionsKept')):]
      end
  where d.user_id = auth.uid() and d.public_key = p_public_key
  returning * into v;
  if found then
    return query select 'known'::text, v.id, v.key_version, v.wrapped_key, v.secret_box, v.wrapped_tag;
  elsif exists (select 1 from public.removed_devices r where r.user_id = auth.uid() and r.public_key = p_public_key) then
    return query select 'removed'::text, null::uuid, null::integer, null::text, null::text, null::text;
  elsif not exists (select 1 from public.user_devices d where d.user_id = auth.uid()) then
    return query select 'first'::text, null::uuid, null::integer, null::text, null::text, null::text;
  else
    return query select 'unknown'::text, null::uuid, private.my_key_version(), null::text, null::text, null::text;
  end if;
end $$;

-- Rows are removed in remove_device_and_rotate and start_over; both now log out every session of each.
create or replace function public.remove_device_and_rotate(
  p_device uuid, p_new_version integer, p_wrapped jsonb, p_details jsonb, p_proof text, p_new_proof text,
  p_unknown jsonb default '[]'::jsonb
) returns void
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_me   uuid := auth.uid();
  v_gone uuid[];
  r      record;
begin
  perform private.require_member();
  perform private.lock_my_keys();
  if jsonb_typeof(p_wrapped) is distinct from 'array' or jsonb_typeof(p_details) is distinct from 'array'
     or jsonb_typeof(p_unknown) is distinct from 'array' then
    raise exception 'bad input' using errcode = 'invalid_parameter_value';
  end if;
  select coalesce(array_agg(x.id), '{}') into v_gone
  from (select p_device as id where p_device is not null
        union select (e #>> '{}')::uuid from jsonb_array_elements(p_unknown) e) x;
  if cardinality(v_gone) = 0 then
    raise exception 'no device to remove' using errcode = 'invalid_parameter_value';
  end if;
  if exists (select 1 from unnest(v_gone) g(id)
             where not exists (select 1 from public.user_devices d where d.id = g.id and d.user_id = v_me)) then
    raise exception 'device not found' using errcode = 'no_data_found';
  end if;
  if p_new_version is distinct from private.my_key_version() + 1 then
    raise exception 'key changed' using errcode = 'object_not_in_prerequisite_state';
  end if;
  perform private.check_proof(p_proof);
  perform private.proof_hash(p_new_proof);

  if (select count(*) from jsonb_array_elements(p_wrapped)) <> (select count(distinct e ->> 'deviceId') from jsonb_array_elements(p_wrapped) e)
     or exists (select 1 from public.user_devices d where d.user_id = v_me and d.id <> all (v_gone)
                and not exists (select 1 from jsonb_array_elements(p_wrapped) e where e ->> 'deviceId' = d.id::text))
     or exists (select 1 from jsonb_array_elements(p_wrapped) e
                where not exists (select 1 from public.user_devices d
                                  where d.user_id = v_me and d.id <> all (v_gone) and d.id::text = e ->> 'deviceId')) then
    raise exception 'the new key must cover exactly your remaining devices' using errcode = 'object_not_in_prerequisite_state';
  end if;
  if (select count(*) from jsonb_array_elements(p_details)) <> (select count(distinct e ->> 'patientId') from jsonb_array_elements(p_details) e)
     or exists (select 1 from public.patient_details pd where pd.owner_user_id = v_me
                and not exists (select 1 from jsonb_array_elements(p_details) e where e ->> 'patientId' = pd.patient_id::text))
     or exists (select 1 from jsonb_array_elements(p_details) e
                where not exists (select 1 from public.patient_details pd
                                  where pd.owner_user_id = v_me and pd.patient_id::text = e ->> 'patientId')) then
    raise exception 'all your patient details must be locked again' using errcode = 'object_not_in_prerequisite_state';
  end if;

  for r in select e ->> 'deviceId' as id, e ->> 'wrapped' as wrapped, e ->> 'box' as box, e ->> 'tag' as tag
           from jsonb_array_elements(p_wrapped) e loop
    perform private.assert_wrapped(r.wrapped);
    perform private.assert_seals(r.box, r.tag);
    update public.user_devices set wrapped_key = r.wrapped, key_version = p_new_version, secret_box = r.box, wrapped_tag = r.tag
    where id = r.id::uuid and user_id = v_me;
  end loop;
  for r in select e ->> 'patientId' as id, e ->> 'locked' as locked from jsonb_array_elements(p_details) e loop
    perform private.assert_locked_text(r.locked);
    update public.patient_details set locked = r.locked, updated_at = now()
    where patient_id = r.id::uuid and owner_user_id = v_me;
  end loop;

  for r in delete from public.user_devices d where d.id = any (v_gone) and d.user_id = v_me
           returning d.id, d.public_key, d.session_id, d.session_ids loop
    perform private.revoke_device_sessions(array_append(r.session_ids, r.session_id));
    insert into public.removed_devices (user_id, public_key) values (v_me, r.public_key)
    on conflict (user_id, public_key) do update set removed_at = now();
    perform private.write_audit('device_remove', 'device', r.id::text, null,
      jsonb_build_object('keyVersion', p_new_version, 'unknown', r.id is distinct from p_device));
  end loop;
  update public.user_keys set key_version = p_new_version, proof_hash = private.proof_hash(p_new_proof) where user_id = v_me;
  delete from public.device_requests where user_id = v_me;
end $$;
