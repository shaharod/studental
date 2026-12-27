-- =============================================================================
-- Studental migration 31 (Revision 4, step 1, 2026-12-27): device keys, no recovery key.
--
-- Patient names + phones are still locked in the browser (patient_details, migration 7), but
-- with a random DATA KEY instead of a key derived from a recovery key. Each of my devices has
-- its own key pair; the server keeps one copy of the data key per device, "wrapped" (locked)
-- with that device's public key. The server can't open any of them.
--
--   * user_keys:       my data key's version (goes up when a device is removed).
--   * user_devices:    my devices: public key, name, the data key wrapped for it.
--   * device_requests: "Add This Device" requests waiting for one of my devices to approve.
--                      No code column: the approving device computes the short code from the
--                      public key itself and compares it with what the new device shows.
--   * removed_devices: public keys I removed, so that device learns it was removed.
--
-- Recovery-key sync (patient_sync, start/reset) is dropped. No real users yet: the old locked
-- details (test data) are deleted, nothing is migrated.
--
-- Also: a new Inbox notice kind 'device_added' ("New device added: <name>") for the same user.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 1. Drop the recovery-key sync
-- -----------------------------------------------------------------------------
drop function public.start_patient_sync(text);
drop function public.reset_patient_sync();
drop function public.save_patient_details(uuid, text);
drop table public.patient_sync;
delete from public.patient_details;

-- -----------------------------------------------------------------------------
-- 2. Tables
-- -----------------------------------------------------------------------------
create table public.user_keys (
  user_id     uuid primary key references auth.users (id) on delete cascade,
  key_version integer not null default 1 check (key_version >= 1)
);

create table public.user_devices (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null references auth.users (id) on delete cascade,
  public_key   text not null unique,
  name         text not null,
  wrapped_key  text not null,
  key_version  integer not null,
  created_at   timestamptz not null default now(),
  last_seen_at timestamptz not null default now(),
  -- Not filled yet (the server can't tell which of my devices approved); kept for later steps.
  approved_by  uuid references public.user_devices (id) on delete set null
);
create index user_devices_user on public.user_devices (user_id);

create table public.device_requests (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null references auth.users (id) on delete cascade,
  public_key text not null,
  name       text not null,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null
);
create index device_requests_user on public.device_requests (user_id);

create table public.removed_devices (
  user_id    uuid not null references auth.users (id) on delete cascade,
  public_key text not null,
  removed_at timestamptz not null default now(),
  primary key (user_id, public_key)
);

-- -----------------------------------------------------------------------------
-- 3. Checks
-- -----------------------------------------------------------------------------

-- A public key: raw P-256 point (65 bytes), base64url without padding = 87 characters.
create function private.assert_public_key(p_key text) returns void
language plpgsql immutable set search_path = ''
as $$
begin
  if p_key is null or p_key !~ '^[A-Za-z0-9_-]{87}$' then
    raise exception 'not a device public key' using errcode = 'invalid_parameter_value';
  end if;
end $$;

-- A wrapped data key: "w1.<ephemeral public key>.<iv>.<sealed>", not longer than the limit.
create function private.assert_wrapped(p_wrapped text) returns void
language plpgsql stable security definer set search_path = ''
as $$
begin
  if p_wrapped is null or p_wrapped !~ '^w1\.[A-Za-z0-9_-]{87}\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$'
     or length(p_wrapped) > private.setting_int('devices.wrappedMaxChars') then
    raise exception 'not a wrapped key' using errcode = 'invalid_parameter_value';
  end if;
end $$;

-- A device name: trimmed, required, not too long, no web addresses (it shows in notices and emails).
create function private.clean_device_name(p_name text) returns text
language plpgsql stable security definer set search_path = ''
as $$
declare v text := regexp_replace(btrim(coalesce(p_name, '')), '\s+', ' ', 'g');
begin
  if v = '' then
    raise exception 'a device name is required' using errcode = 'invalid_parameter_value';
  end if;
  if char_length(v) > private.setting_int('devices.nameMaxLength') then
    raise exception 'device name is too long (max % characters)', private.setting_int('devices.nameMaxLength')
      using errcode = 'invalid_parameter_value';
  end if;
  perform private.refuse_web_address(v, 'device name');
  return v;
end $$;

-- One person's device changes run one at a time (first device, approve, remove, save details).
create function private.lock_my_keys() returns void
language sql volatile security definer set search_path = ''
as $$
  select pg_advisory_xact_lock(hashtextextended('studental.user_keys:' || auth.uid()::text, 0))
$$;

create function private.my_key_version() returns integer
language sql stable security definer set search_path = ''
as $$
  select key_version from public.user_keys where user_id = auth.uid()
$$;

-- -----------------------------------------------------------------------------
-- 4. This device
-- -----------------------------------------------------------------------------

-- What the server knows about the device with this public key (see ThisDeviceState in
-- src/lib/devices/types.ts): 'known' (+ its wrapped key), 'removed', 'first' (I have no
-- devices yet) or 'unknown' (needs approval). A known device's "last used" is updated.
create function public.this_device(p_public_key text)
returns table (kind text, device_id uuid, key_version integer, wrapped text)
language plpgsql volatile security definer set search_path = ''
as $$
declare v public.user_devices;
begin
  perform private.require_member();
  perform private.assert_public_key(p_public_key);
  update public.user_devices d set last_seen_at = now()
  where d.user_id = auth.uid() and d.public_key = p_public_key
  returning * into v;
  if found then
    return query select 'known'::text, v.id, v.key_version, v.wrapped_key;
  elsif exists (select 1 from public.removed_devices r where r.user_id = auth.uid() and r.public_key = p_public_key) then
    return query select 'removed'::text, null::uuid, null::integer, null::text;
  elsif not exists (select 1 from public.user_devices d where d.user_id = auth.uid()) then
    return query select 'first'::text, null::uuid, null::integer, null::text;
  else
    return query select 'unknown'::text, null::uuid, null::integer, null::text;
  end if;
end $$;

-- First device only (I have no devices): register it with the data key it made and wrapped for
-- itself (version 1). Returns the device id.
create function public.register_first_device(p_public_key text, p_name text, p_wrapped text)
returns uuid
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
  v_name := private.clean_device_name(p_name);
  perform private.lock_my_keys();
  if exists (select 1 from public.user_devices where user_id = v_me) then
    raise exception 'you already have a device: ask it to approve this one' using errcode = 'unique_violation';
  end if;
  if exists (select 1 from public.removed_devices where user_id = v_me and public_key = p_public_key) then
    raise exception 'this device was removed' using errcode = 'insufficient_privilege';
  end if;
  -- No devices = no data key anywhere (forget_this_device clears it with the last device).
  delete from public.patient_details where owner_user_id = v_me;
  insert into public.user_keys (user_id, key_version) values (v_me, 1)
  on conflict (user_id) do update set key_version = 1;
  insert into public.user_devices (user_id, public_key, name, wrapped_key, key_version)
  values (v_me, p_public_key, v_name, p_wrapped, 1)
  returning id into v_id;
  perform private.write_audit('device_add', 'device', v_id::text, null, jsonb_build_object('first', true));
  return v_id;
end $$;

-- This device leaves (Log Out & Forget This Device): its own row goes, no key change.
create function public.forget_this_device(p_public_key text) returns void
language plpgsql volatile security definer set search_path = ''
as $$
declare v_id uuid;
begin
  perform private.require_member();
  perform private.assert_public_key(p_public_key);
  perform private.lock_my_keys();
  delete from public.user_devices where user_id = auth.uid() and public_key = p_public_key
  returning id into v_id;
  if v_id is not null then
    perform private.write_audit('device_remove', 'device', v_id::text, null, jsonb_build_object('self', true));
  end if;
  -- The last device left: nobody holds the data key any more, so the locked details can't be
  -- opened by anyone. They go, and the next device starts fresh as a first device.
  if not exists (select 1 from public.user_devices where user_id = auth.uid()) then
    delete from public.patient_details where owner_user_id = auth.uid();
    delete from public.user_keys where user_id = auth.uid();
    delete from public.device_requests where user_id = auth.uid();
  end if;
end $$;

-- -----------------------------------------------------------------------------
-- 5. Adding a device
-- -----------------------------------------------------------------------------

-- Removes my expired requests (no cron: on every read/write).
create function private.drop_expired_requests() returns void
language sql volatile security definer set search_path = ''
as $$
  delete from public.device_requests where user_id = auth.uid() and expires_at <= now()
$$;

-- New device: ask to be added. Replaces my earlier open request for the same key.
create function public.request_device_approval(p_public_key text, p_name text)
returns table (request_id uuid, expires_at timestamptz)
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_me   uuid := auth.uid();
  v_name text;
begin
  perform private.require_member();
  perform private.assert_public_key(p_public_key);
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
  insert into public.device_requests (user_id, public_key, name, expires_at)
  values (v_me, p_public_key, v_name, now() + make_interval(mins => private.setting_int('devices.requestMin')))
  returning id, device_requests.expires_at;
end $$;

-- Approving device: my open requests.
create function public.my_device_requests()
returns table (id uuid, name text, public_key text, expires_at timestamptz)
language plpgsql volatile security definer set search_path = ''
as $$
begin
  perform private.require_member();
  perform private.drop_expired_requests();
  return query
  select r.id, r.name, r.public_key, r.expires_at
  from public.device_requests r
  where r.user_id = auth.uid()
  order by r.created_at desc;
end $$;

-- Approving device: add the requesting device with the data key wrapped for its public key.
-- The key must equal the request's (the approving device checked it against the QR / short
-- code), and the version must be my current one. Writes the "New device added" notice.
-- Returns the new device's name (for the email).
create function public.approve_device(p_request uuid, p_public_key text, p_wrapped text, p_key_version integer)
returns text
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
  if (select count(*) from public.user_devices where user_id = v_me) >= private.setting_int('devices.maxDevices') then
    raise exception 'too many devices' using errcode = 'program_limit_exceeded';
  end if;

  insert into public.user_devices (user_id, public_key, name, wrapped_key, key_version)
  values (v_me, p_public_key, v_req.name, p_wrapped, p_key_version)
  returning id into v_id;
  delete from public.device_requests where id = p_request;
  delete from public.removed_devices where user_id = v_me and public_key = p_public_key;

  insert into public.schedule_notices (recipient_id, actor_id, action_id, kind, device_name)
  values (v_me, v_me, gen_random_uuid(), 'device_added', v_req.name);
  perform private.write_audit('device_add', 'device', v_id::text);
  return v_req.name;
end $$;

-- -----------------------------------------------------------------------------
-- 6. My devices
-- -----------------------------------------------------------------------------

create function public.rename_device(p_device uuid, p_name text) returns void
language plpgsql volatile security definer set search_path = ''
as $$
declare v_name text;
begin
  perform private.require_member();
  v_name := private.clean_device_name(p_name);
  update public.user_devices set name = v_name where id = p_device and user_id = auth.uid();
  if not found then
    raise exception 'device not found' using errcode = 'no_data_found';
  end if;
  perform private.write_audit('device_rename', 'device', p_device::text);
end $$;

-- Remove a (lost) device and change the data key, all at once. p_wrapped: [{deviceId, wrapped}]
-- for EXACTLY my remaining devices; p_details: [{patientId, locked}] for EXACTLY my locked
-- patient details. Anything else (version moved on, a device or row missing or extra) is refused.
create function public.remove_device_and_rotate(p_device uuid, p_new_version integer, p_wrapped jsonb, p_details jsonb)
returns void
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_me  uuid := auth.uid();
  v_pub text;
  r     record;
begin
  perform private.require_member();
  perform private.lock_my_keys();
  if jsonb_typeof(p_wrapped) is distinct from 'array' or jsonb_typeof(p_details) is distinct from 'array' then
    raise exception 'bad input' using errcode = 'invalid_parameter_value';
  end if;
  select public_key into v_pub from public.user_devices where id = p_device and user_id = v_me;
  if not found then
    raise exception 'device not found' using errcode = 'no_data_found';
  end if;
  if p_new_version is distinct from private.my_key_version() + 1 then
    raise exception 'key changed' using errcode = 'object_not_in_prerequisite_state';
  end if;

  -- Wrapped keys: one per remaining device, no more, no less.
  if (select count(*) from jsonb_array_elements(p_wrapped)) <> (select count(distinct e ->> 'deviceId') from jsonb_array_elements(p_wrapped) e)
     or exists (select 1 from public.user_devices d where d.user_id = v_me and d.id <> p_device
                and not exists (select 1 from jsonb_array_elements(p_wrapped) e where e ->> 'deviceId' = d.id::text))
     or exists (select 1 from jsonb_array_elements(p_wrapped) e
                where not exists (select 1 from public.user_devices d
                                  where d.user_id = v_me and d.id <> p_device and d.id::text = e ->> 'deviceId')) then
    raise exception 'the new key must cover exactly your remaining devices' using errcode = 'object_not_in_prerequisite_state';
  end if;
  -- Details: one per locked patient of mine, no more, no less.
  if (select count(*) from jsonb_array_elements(p_details)) <> (select count(distinct e ->> 'patientId') from jsonb_array_elements(p_details) e)
     or exists (select 1 from public.patient_details pd where pd.owner_user_id = v_me
                and not exists (select 1 from jsonb_array_elements(p_details) e where e ->> 'patientId' = pd.patient_id::text))
     or exists (select 1 from jsonb_array_elements(p_details) e
                where not exists (select 1 from public.patient_details pd
                                  where pd.owner_user_id = v_me and pd.patient_id::text = e ->> 'patientId')) then
    raise exception 'all your patient details must be locked again' using errcode = 'object_not_in_prerequisite_state';
  end if;

  for r in select e ->> 'deviceId' as id, e ->> 'wrapped' as wrapped from jsonb_array_elements(p_wrapped) e loop
    perform private.assert_wrapped(r.wrapped);
    update public.user_devices set wrapped_key = r.wrapped, key_version = p_new_version
    where id = r.id::uuid and user_id = v_me;
  end loop;
  for r in select e ->> 'patientId' as id, e ->> 'locked' as locked from jsonb_array_elements(p_details) e loop
    perform private.assert_locked_text(r.locked);
    update public.patient_details set locked = r.locked, updated_at = now()
    where patient_id = r.id::uuid and owner_user_id = v_me;
  end loop;

  delete from public.user_devices where id = p_device;
  insert into public.removed_devices (user_id, public_key) values (v_me, v_pub)
  on conflict (user_id, public_key) do update set removed_at = now();
  update public.user_keys set key_version = p_new_version where user_id = v_me;
  delete from public.device_requests where user_id = v_me;  -- approvals under the old key would be refused anyway
  perform private.write_audit('device_remove', 'device', p_device::text, null, jsonb_build_object('keyVersion', p_new_version));
end $$;

-- -----------------------------------------------------------------------------
-- 7. Saving locked details: with my current key version
-- -----------------------------------------------------------------------------

-- Save (add or replace) the locked name + phone of one of MY patients, locked with data key
-- version p_key_version. Another version -> 'key changed' (55000): re-fetch the key and retry.
create function public.save_patient_details(p_patient_id uuid, p_locked text, p_key_version integer)
returns timestamptz
language plpgsql security definer set search_path = ''
as $$
declare v_now timestamptz := now();
begin
  perform private.require_member();
  perform private.assert_locked_text(p_locked);
  perform private.lock_my_keys();  -- a key change and a save never cross
  if p_key_version is distinct from private.my_key_version() then
    raise exception 'key changed' using errcode = 'object_not_in_prerequisite_state';
  end if;
  if not exists (
    select 1 from public.patients p
    where p.id = p_patient_id and p.owner_user_id = auth.uid() and private.is_active_member(p.workspace_id)
  ) then
    raise exception 'only the patient''s owner can save their details' using errcode = 'insufficient_privilege';
  end if;
  insert into public.patient_details (patient_id, owner_user_id, locked, updated_at)
  values (p_patient_id, auth.uid(), p_locked, v_now)
  on conflict (patient_id) do update set locked = excluded.locked, updated_at = excluded.updated_at;
  return v_now;
end $$;

-- -----------------------------------------------------------------------------
-- 8. "New device added" notice (Inbox + push)
-- -----------------------------------------------------------------------------
alter table public.schedule_notices add column device_name text;
alter table public.schedule_notices drop constraint schedule_notices_kind_check;
alter table public.schedule_notices add constraint schedule_notices_kind_check
  check (kind in ('change', 'approved', 'name_change', 'device_added'));
alter table public.schedule_notices add constraint schedule_notices_device_check
  check ((kind = 'device_added') = (device_name is not null));

-- The Schedule inbox list (migration 27) + the device name of a device_added notice.
drop function public.my_inbox_notices();
create function public.my_inbox_notices()
returns table (
  id uuid, actor_id uuid, actor_name text, created_at timestamptz, opened jsonb, removed jsonb,
  read boolean, archived boolean, outcome text, can_open_same boolean, remove_choice text, kind text,
  old_name text, new_name text, device_name text
)
language plpgsql security definer set search_path = ''
as $$
begin
  if not private.session_ok() then
    return;
  end if;
  perform private.inbox_tidy();
  return query
  select n.id, n.actor_id, p.first_name, n.created_at,
         private.spans_json(n.opened), private.spans_json(n.removed),
         n.seen_at is not null, n.archived_at is not null, n.outcome,
         n.kind = 'change' and (n.outcome is null or n.outcome = 'ok')
           and not isempty(private.open_same_target(n.actor_id, n.opened)),
         case when n.outcome is null and n.kind = 'change' then private.removal_choice(n.actor_id, n.removed) end,
         n.kind, n.old_name, n.new_name, n.device_name
  from public.schedule_notices n
  left join public.profiles p on p.user_id = n.actor_id
  where n.recipient_id = auth.uid() and n.deleted_at is null
  order by n.created_at desc;
end $$;

-- Push (migration 27) + the device name; a device_added notice has no times but is still sent.
drop function public.push_take(integer);
create function public.push_take(p_limit integer)
returns table (
  queue_id bigint, user_id uuid, kind text, skip boolean,
  starts_at timestamptz,                       -- booking_request
  notice_kind text, actor_name text,           -- schedule_notice
  opened jsonb, removed jsonb,
  badge integer, devices jsonb,                -- [{ endpoint, p256dh, auth }]
  old_name text, new_name text,                -- schedule_notice, kind name_change
  device_name text                             -- schedule_notice, kind device_added
)
language plpgsql security definer set search_path = ''
as $$
begin
  delete from private.push_queue q
  where q.created_at < now() - make_interval(hours => private.setting_int('push.queueKeepHours'))
     or q.tries >= private.setting_int('push.maxTries');

  return query
  with picked as (
    select q.id from private.push_queue q
    where q.sent_at is null and (q.claimed_at is null or q.claimed_at < now() - interval '1 minute')
    order by q.created_at
    limit greatest(p_limit, 0)
    for update skip locked
  ), claimed as (
    update private.push_queue q set claimed_at = now()
    from picked where q.id = picked.id
    returning q.*
  )
  select c.id, c.user_id, c.kind,
         case c.kind
           when 'booking_request' then a.id is null or a.status::text <> 'requested' or a.ends_at <= now()
           else n.id is null or n.outcome is not null
                or (n.kind not in ('name_change', 'device_added') and isempty(n.opened) and isempty(n.removed))
         end,
         a.starts_at,
         n.kind, p.first_name,
         case when n.id is null then null else private.spans_json(n.opened) end,
         case when n.id is null then null else private.spans_json(n.removed) end,
         private.inbox_count(c.user_id),
         coalesce((select jsonb_agg(jsonb_build_object('endpoint', s.endpoint, 'p256dh', s.p256dh, 'auth', s.auth))
                   from public.push_subscriptions s where s.user_id = c.user_id), '[]'::jsonb),
         n.old_name, n.new_name, n.device_name
  from claimed c
  left join public.appointments a on c.kind = 'booking_request' and a.id = c.source_id
  left join public.schedule_notices n on c.kind = 'schedule_notice' and n.id = c.source_id
  left join public.profiles p on p.user_id = n.actor_id
  order by c.created_at;
end $$;

-- -----------------------------------------------------------------------------
-- 9. Security: only the owner reads; nobody writes directly.
-- -----------------------------------------------------------------------------
alter table public.user_keys       enable row level security;
alter table public.user_devices    enable row level security;
alter table public.device_requests enable row level security;
alter table public.removed_devices enable row level security;

revoke all on public.user_keys, public.user_devices, public.device_requests, public.removed_devices from anon, authenticated;
grant select on public.user_keys, public.user_devices, public.device_requests to authenticated;

create policy user_keys_select on public.user_keys for select to authenticated
  using (user_id = auth.uid() and private.session_ok());
create policy user_devices_select on public.user_devices for select to authenticated
  using (user_id = auth.uid() and private.session_ok());
create policy device_requests_select on public.device_requests for select to authenticated
  using (user_id = auth.uid() and private.session_ok());
-- removed_devices: no policy, no grant (read only through this_device).

revoke execute on function
  private.assert_public_key(text),
  private.assert_wrapped(text),
  private.clean_device_name(text),
  private.lock_my_keys(),
  private.my_key_version(),
  private.drop_expired_requests()
from public, anon, authenticated;

revoke execute on function
  public.this_device(text),
  public.register_first_device(text, text, text),
  public.forget_this_device(text),
  public.request_device_approval(text, text),
  public.my_device_requests(),
  public.approve_device(uuid, text, text, integer),
  public.rename_device(uuid, text),
  public.remove_device_and_rotate(uuid, integer, jsonb, jsonb),
  public.save_patient_details(uuid, text, integer),
  public.my_inbox_notices(),
  public.push_take(integer)
from public, anon;
grant execute on function
  public.this_device(text),
  public.register_first_device(text, text, text),
  public.forget_this_device(text),
  public.request_device_approval(text, text),
  public.my_device_requests(),
  public.approve_device(uuid, text, text, integer),
  public.rename_device(uuid, text),
  public.remove_device_and_rotate(uuid, integer, jsonb, jsonb),
  public.save_patient_details(uuid, text, integer),
  public.my_inbox_notices()
to authenticated;
revoke execute on function public.push_take(integer) from authenticated;
grant execute on function public.push_take(integer) to service_role;
