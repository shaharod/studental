-- =============================================================================
-- Studental migration 33 (Revision 4, step 3, 2026-12-28): device seals, Start Over, second-device banner.
--
-- Seals (so a break-in to ONLY the database can't add a fake device or hand a device a fake key):
--   * user_devices.secret_box:  the device's random secret, locked with the data key (made in the browser).
--                               A row whose box doesn't open was not written by one of my devices.
--   * user_devices.wrapped_tag: HMAC(device secret, wrapped key). The device refuses a wrapped key whose tag
--                               doesn't check.
--   * device_requests.code_seal: HMAC(typed code, public key), made by the new device. The typed code is a
--                               random one-time secret now; the approving device checks the key with it.
--   The database only stores and shape-checks these; the browsers do the checking. Rows from step 1 have no
--   seals yet: the first device per account that runs step 3 seals them (seal_devices).
--
-- Start Over (start_over): a device that needs approval, after every other device is lost, becomes my only
-- device with a new data key. Names saved before (nobody can open them) are deleted; codes, appointments,
-- procedures and courses stay.
--
-- Second-device banner: user_keys.nudge_off / nudge_snoozed_until; device_nudge(), set_device_nudge().
-- =============================================================================

alter table public.user_devices add column secret_box text, add column wrapped_tag text;
alter table public.device_requests add column code_seal text;
alter table public.user_keys
  add column nudge_off boolean not null default false,
  add column nudge_snoozed_until timestamptz;

-- -----------------------------------------------------------------------------
-- 1. Shape checks
-- -----------------------------------------------------------------------------

-- A secret box: "s1.<iv 12 bytes>.<sealed>", not longer than the wrapped-key limit.
create function private.assert_box(p_box text) returns void
language plpgsql stable security definer set search_path = ''
as $$
begin
  if p_box is null or p_box !~ '^s1\.[A-Za-z0-9_-]{16}\.[A-Za-z0-9_-]+$'
     or length(p_box) > private.setting_int('devices.wrappedMaxChars') then
    raise exception 'not a secret box' using errcode = 'invalid_parameter_value';
  end if;
end $$;

-- A tag / seal: HMAC-SHA256, 32 bytes base64url = 43 characters.
create function private.assert_tag(p_tag text) returns void
language plpgsql immutable set search_path = ''
as $$
begin
  if p_tag is null or p_tag !~ '^[A-Za-z0-9_-]{43}$' then
    raise exception 'not a tag' using errcode = 'invalid_parameter_value';
  end if;
end $$;

-- Both or neither (callers from before step 3 send neither).
create function private.assert_seals(p_box text, p_tag text) returns void
language plpgsql stable security definer set search_path = ''
as $$
begin
  if p_box is null and p_tag is null then
    return;
  end if;
  perform private.assert_box(p_box);
  perform private.assert_tag(p_tag);
end $$;

-- Log a device's session out (it was removed): refused from now on, refresh token deleted where allowed.
create function private.revoke_device_session(p_session uuid) returns void
language plpgsql volatile security definer set search_path = ''
as $$
begin
  if p_session is null or p_session is not distinct from private.my_session_id() then
    return;
  end if;
  insert into private.revoked_sessions (session_id, user_id) values (p_session, auth.uid()) on conflict do nothing;
  begin
    delete from auth.sessions where id = p_session and user_id = auth.uid();
  exception when insufficient_privilege then
    null;
  end;
end $$;

-- -----------------------------------------------------------------------------
-- 2. This device: + its seals; an unknown device also learns the current key version (for Start Over)
-- -----------------------------------------------------------------------------
drop function public.this_device(text);
create function public.this_device(p_public_key text)
returns table (kind text, device_id uuid, key_version integer, wrapped text, secret_box text, wrapped_tag text)
language plpgsql volatile security definer set search_path = ''
as $$
declare v public.user_devices;
begin
  if auth.uid() is not null and private.session_revoked() then
    return query select 'removed'::text, null::uuid, null::integer, null::text, null::text, null::text;
    return;
  end if;
  perform private.require_member();
  perform private.assert_public_key(p_public_key);
  update public.user_devices d set last_seen_at = now(), session_id = coalesce(private.my_session_id(), d.session_id)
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

-- -----------------------------------------------------------------------------
-- 3. First device / approving: + seals
-- -----------------------------------------------------------------------------
drop function public.register_first_device(text, text, text, text);
create function public.register_first_device(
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
  insert into public.user_devices (user_id, public_key, name, wrapped_key, key_version, session_id, secret_box, wrapped_tag)
  values (v_me, p_public_key, v_name, p_wrapped, 1, private.my_session_id(), p_box, p_tag)
  returning id into v_id;
  perform private.write_audit('device_add', 'device', v_id::text, null, jsonb_build_object('first', true));
  return v_id;
end $$;

drop function public.request_device_approval(text, text);
create function public.request_device_approval(p_public_key text, p_name text, p_code_seal text default null)
returns table (request_id uuid, expires_at timestamptz)
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_me   uuid := auth.uid();
  v_name text;
begin
  perform private.require_member();
  perform private.assert_public_key(p_public_key);
  if p_code_seal is not null then
    perform private.assert_tag(p_code_seal);
  end if;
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

drop function public.my_device_requests();
create function public.my_device_requests()
returns table (id uuid, name text, public_key text, expires_at timestamptz, code_seal text)
language plpgsql volatile security definer set search_path = ''
as $$
begin
  perform private.require_member();
  perform private.drop_expired_requests();
  return query
  select r.id, r.name, r.public_key, r.expires_at, r.code_seal
  from public.device_requests r
  where r.user_id = auth.uid()
  order by r.created_at desc;
end $$;

drop function public.approve_device(uuid, text, text, integer, text);
create function public.approve_device(
  p_request uuid, p_public_key text, p_wrapped text, p_key_version integer, p_proof text,
  p_box text default null, p_tag text default null
) returns text
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_me  uuid := auth.uid();
  v_req public.device_requests;
  v_id  uuid;
begin
  perform private.require_member();
  perform private.assert_public_key(p_public_key);
  perform private.assert_wrapped(p_wrapped);
  perform private.assert_seals(p_box, p_tag);
  perform private.lock_my_keys();
  perform private.drop_expired_requests();
  select * into v_req from public.device_requests where id = p_request and user_id = v_me;
  if not found then
    raise exception 'request not found or expired' using errcode = 'no_data_found';
  end if;
  if v_req.public_key <> p_public_key then
    raise exception 'the device key doesn''t match the request' using errcode = 'invalid_parameter_value';
  end if;
  if p_key_version is distinct from private.my_key_version() then
    raise exception 'key changed' using errcode = 'object_not_in_prerequisite_state';
  end if;
  perform private.check_proof(p_proof);
  if (select count(*) from public.user_devices where user_id = v_me) >= private.setting_int('devices.maxDevices') then
    raise exception 'too many devices' using errcode = 'program_limit_exceeded';
  end if;

  insert into public.user_devices (user_id, public_key, name, wrapped_key, key_version, secret_box, wrapped_tag)
  values (v_me, p_public_key, v_req.name, p_wrapped, p_key_version, p_box, p_tag)
  returning id into v_id;
  delete from public.device_requests where id = p_request;
  delete from public.removed_devices where user_id = v_me and public_key = p_public_key;

  insert into public.schedule_notices (recipient_id, actor_id, action_id, kind, device_name)
  values (v_me, v_me, gen_random_uuid(), 'device_added', v_req.name);
  perform private.write_audit('device_add', 'device', v_id::text);
  return v_req.name;
end $$;

-- -----------------------------------------------------------------------------
-- 4. Seals for existing devices, and a new device's own long secret
-- -----------------------------------------------------------------------------

-- The device keys of my devices (seals included), for the key engine. (Table reads would do too; one call is
-- simpler and returns exactly what the engine checks.)
create function public.my_device_keys()
returns table (id uuid, public_key text, key_version integer, wrapped_key text, secret_box text, wrapped_tag text)
language plpgsql stable security definer set search_path = ''
as $$
begin
  perform private.require_member();
  return query
  select d.id, d.public_key, d.key_version, d.wrapped_key, d.secret_box, d.wrapped_tag
  from public.user_devices d where d.user_id = auth.uid()
  order by d.created_at;
end $$;

-- Seal my devices from before step 3 (no box yet), all at once: p_rows = [{deviceId, box, tag}] for EXACTLY my
-- devices without a box. Needs the key proof (a device that holds the data key made the boxes).
create function public.seal_devices(p_rows jsonb, p_key_version integer, p_proof text) returns void
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_me uuid := auth.uid();
  r    record;
begin
  perform private.require_member();
  perform private.lock_my_keys();
  if jsonb_typeof(p_rows) is distinct from 'array' then
    raise exception 'bad input' using errcode = 'invalid_parameter_value';
  end if;
  if p_key_version is distinct from private.my_key_version() then
    raise exception 'key changed' using errcode = 'object_not_in_prerequisite_state';
  end if;
  perform private.check_proof(p_proof);
  if (select count(*) from jsonb_array_elements(p_rows)) <> (select count(distinct e ->> 'deviceId') from jsonb_array_elements(p_rows) e)
     or exists (select 1 from public.user_devices d where d.user_id = v_me and d.secret_box is null
                and not exists (select 1 from jsonb_array_elements(p_rows) e where e ->> 'deviceId' = d.id::text))
     or exists (select 1 from jsonb_array_elements(p_rows) e
                where not exists (select 1 from public.user_devices d
                                  where d.user_id = v_me and d.secret_box is null and d.id::text = e ->> 'deviceId')) then
    raise exception 'the seals must cover exactly your devices without one' using errcode = 'object_not_in_prerequisite_state';
  end if;
  for r in select e ->> 'deviceId' as id, e ->> 'box' as box, e ->> 'tag' as tag from jsonb_array_elements(p_rows) e loop
    perform private.assert_box(r.box);
    perform private.assert_tag(r.tag);
    update public.user_devices set secret_box = r.box, wrapped_tag = r.tag where id = r.id::uuid and user_id = v_me;
  end loop;
  perform private.write_audit('device_seal', 'device', null, null, jsonb_build_object('count', jsonb_array_length(p_rows)));
end $$;

-- A newly approved device swaps the one-time secret it was approved with for its own long one: its new box + tag.
create function public.finish_device_setup(p_public_key text, p_key_version integer, p_box text, p_tag text, p_proof text) returns void
language plpgsql volatile security definer set search_path = ''
as $$
begin
  perform private.require_member();
  perform private.assert_public_key(p_public_key);
  perform private.assert_box(p_box);
  perform private.assert_tag(p_tag);
  perform private.lock_my_keys();
  if p_key_version is distinct from private.my_key_version() then
    raise exception 'key changed' using errcode = 'object_not_in_prerequisite_state';
  end if;
  perform private.check_proof(p_proof);
  update public.user_devices set secret_box = p_box, wrapped_tag = p_tag
  where user_id = auth.uid() and public_key = p_public_key and key_version = p_key_version;
  if not found then
    raise exception 'device not found' using errcode = 'no_data_found';
  end if;
end $$;

-- -----------------------------------------------------------------------------
-- 5. Remove devices and change the data key: + seals, + unknown devices dropped in the same call
-- -----------------------------------------------------------------------------
-- p_device: the device I chose to remove (null when only unknown devices go). p_unknown: [deviceId] of rows whose
-- box didn't open (not written by my devices). p_wrapped: [{deviceId, wrapped, box?, tag?}] for EXACTLY my other
-- devices; p_details: [{patientId, locked}] for EXACTLY my locked details.
drop function public.remove_device_and_rotate(uuid, integer, jsonb, jsonb, text, text);
create function public.remove_device_and_rotate(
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
           returning d.id, d.public_key, d.session_id loop
    perform private.revoke_device_session(r.session_id);
    insert into public.removed_devices (user_id, public_key) values (v_me, r.public_key)
    on conflict (user_id, public_key) do update set removed_at = now();
    perform private.write_audit('device_remove', 'device', r.id::text, null,
      jsonb_build_object('keyVersion', p_new_version, 'unknown', r.id is distinct from p_device));
  end loop;
  update public.user_keys set key_version = p_new_version, proof_hash = private.proof_hash(p_new_proof) where user_id = v_me;
  delete from public.device_requests where user_id = v_me;
end $$;

-- -----------------------------------------------------------------------------
-- 6. Start Over
-- -----------------------------------------------------------------------------
-- A device that isn't one of mine (every device I had is lost) becomes my only device with a new data key
-- (version p_new_version = current + 1). Every other device is removed and logged out; the locked details nobody
-- can open any more and waiting requests are deleted. Returns the new device's id.
create function public.start_over(
  p_public_key text, p_name text, p_new_version integer, p_wrapped text, p_proof text, p_box text, p_tag text
) returns uuid
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_me   uuid := auth.uid();
  v_name text;
  v_id   uuid;
  v_n    integer := 0;
  r      record;
begin
  perform private.require_member();
  perform private.assert_public_key(p_public_key);
  perform private.assert_wrapped(p_wrapped);
  perform private.assert_box(p_box);
  perform private.assert_tag(p_tag);
  v_name := private.clean_device_name(p_name);
  perform private.lock_my_keys();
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

  for r in delete from public.user_devices d where d.user_id = v_me returning d.public_key, d.session_id loop
    perform private.revoke_device_session(r.session_id);
    insert into public.removed_devices (user_id, public_key) values (v_me, r.public_key)
    on conflict (user_id, public_key) do update set removed_at = now();
    v_n := v_n + 1;
  end loop;
  delete from public.patient_details where owner_user_id = v_me;
  delete from public.device_requests where user_id = v_me;
  update public.user_keys set key_version = p_new_version, proof_hash = private.proof_hash(p_proof) where user_id = v_me;
  insert into public.user_devices (user_id, public_key, name, wrapped_key, key_version, session_id, secret_box, wrapped_tag)
  values (v_me, p_public_key, v_name, p_wrapped, p_new_version, private.my_session_id(), p_box, p_tag)
  returning id into v_id;
  perform private.write_audit('device_start_over', 'device', v_id::text, null, jsonb_build_object('removed', v_n));
  return v_id;
end $$;

-- -----------------------------------------------------------------------------
-- 7. Second-device banner
-- -----------------------------------------------------------------------------
-- Show it? Exactly one device, not "never", not snoozed.
create function public.device_nudge() returns boolean
language plpgsql stable security definer set search_path = ''
as $$
begin
  perform private.require_member();
  return (select count(*) from public.user_devices where user_id = auth.uid()) = 1
     and not exists (select 1 from public.user_keys k where k.user_id = auth.uid()
                     and (k.nudge_off or coalesce(k.nudge_snoozed_until > now(), false)));
end $$;

-- 'later' = hidden until the start of the next calendar day (calendar.timeZone); 'never' = for good.
create function public.set_device_nudge(p_choice text) returns void
language plpgsql volatile security definer set search_path = ''
as $$
declare v_tz text := private.setting_text('calendar.timeZone');
begin
  perform private.require_member();
  if p_choice = 'never' then
    update public.user_keys set nudge_off = true where user_id = auth.uid();
  elsif p_choice = 'later' then
    update public.user_keys
    set nudge_snoozed_until = (date_trunc('day', now() at time zone v_tz) + interval '1 day') at time zone v_tz
    where user_id = auth.uid();
  else
    raise exception 'bad choice' using errcode = 'invalid_parameter_value';
  end if;
end $$;

-- -----------------------------------------------------------------------------
-- 8. Grants
-- -----------------------------------------------------------------------------
revoke execute on function
  private.assert_box(text), private.assert_tag(text), private.assert_seals(text, text), private.revoke_device_session(uuid)
from public, anon, authenticated;

revoke execute on function
  public.this_device(text),
  public.register_first_device(text, text, text, text, text, text),
  public.request_device_approval(text, text, text),
  public.my_device_requests(),
  public.approve_device(uuid, text, text, integer, text, text, text),
  public.my_device_keys(),
  public.seal_devices(jsonb, integer, text),
  public.finish_device_setup(text, integer, text, text, text),
  public.remove_device_and_rotate(uuid, integer, jsonb, jsonb, text, text, jsonb),
  public.start_over(text, text, integer, text, text, text, text),
  public.device_nudge(),
  public.set_device_nudge(text)
from public, anon;
grant execute on function
  public.this_device(text),
  public.register_first_device(text, text, text, text, text, text),
  public.request_device_approval(text, text, text),
  public.my_device_requests(),
  public.approve_device(uuid, text, text, integer, text, text, text),
  public.my_device_keys(),
  public.seal_devices(jsonb, integer, text),
  public.finish_device_setup(text, integer, text, text, text),
  public.remove_device_and_rotate(uuid, integer, jsonb, jsonb, text, text, jsonb),
  public.start_over(text, text, integer, text, text, text, text),
  public.device_nudge(),
  public.set_device_nudge(text)
to authenticated;
