-- =============================================================================
-- Studental migration 35 (Revision 4, step 3, 2026-12-28): Start Over needs a passkey or an emailed code
-- (user, 2026-12-28), and tells my other devices.
--
--   * My account has an approved passkey → Start Over only from a login made with it (an attacker with my password
--     and my mailbox has no passkey).
--   * No passkey → a 6-digit code emailed at the moment of Start Over (it also warns me early, with a "change your
--     password" link). Only its hash is kept, per login session, like the login code (migration 32).
--   * After Start Over: a notice + push "Your account started over on <device>" (push reaches my old phones too).
--   * Every session of each removed device is logged out (migration 34).
-- =============================================================================

create table private.start_over_codes (
  session_id  uuid primary key,
  user_id     uuid not null references auth.users (id) on delete cascade,
  code_hash   text not null check (char_length(code_hash) = 64),
  sent_at     timestamptz not null default now(),
  expires_at  timestamptz not null,
  tries       int not null default 0,
  verified_at timestamptz
);
create index start_over_codes_user_idx on private.start_over_codes (user_id);
alter table private.start_over_codes enable row level security;
revoke all on private.start_over_codes from public, anon, authenticated;

-- -----------------------------------------------------------------------------
-- Server-only (admin client): the code. Limits come from the config as arguments.
-- -----------------------------------------------------------------------------

-- A new code for this session. 'wait' within p_resend_sec of the last one, else 'sent'.
create function public.start_over_code_save(p_session uuid, p_user uuid, p_code_hash text, p_valid_min int, p_resend_sec int)
returns text
language plpgsql security definer set search_path = ''
as $$
declare v_last timestamptz;
begin
  select sent_at into v_last from private.start_over_codes where session_id = p_session for update;
  if v_last is not null and v_last > now() - make_interval(secs => p_resend_sec) then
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

-- Check a typed code: 'ok' (marked verified; start_over may run until it expires), 'wrong', 'used_up', 'expired', 'none'.
create function public.start_over_code_check(p_session uuid, p_code_hash text, p_max_tries int) returns text
language plpgsql security definer set search_path = ''
as $$
declare v private.start_over_codes%rowtype;
begin
  select * into v from private.start_over_codes where session_id = p_session for update;
  if not found then return 'none'; end if;
  if v.expires_at <= now() then return 'expired'; end if;
  if v.verified_at is not null then return 'ok'; end if;
  if v.tries >= p_max_tries then return 'used_up'; end if;
  if v.code_hash = p_code_hash then
    update private.start_over_codes set verified_at = now() where session_id = p_session;
    return 'ok';
  end if;
  update private.start_over_codes set tries = tries + 1 where session_id = p_session;
  return case when v.tries + 1 >= p_max_tries then 'used_up' else 'wrong' end;
end $$;

revoke execute on function public.start_over_code_save(uuid, uuid, text, int, int), public.start_over_code_check(uuid, text, int)
from public, anon, authenticated;
grant execute on function public.start_over_code_save(uuid, uuid, text, int, int), public.start_over_code_check(uuid, text, int)
to service_role;

-- -----------------------------------------------------------------------------
-- What Start Over needs from this login: 'ready', 'passkey' (log in with the passkey first) or 'code'.
-- -----------------------------------------------------------------------------
create function private.start_over_step() returns text
language sql stable security definer set search_path = ''
as $$
  select case
    when exists (select 1 from private.approved_passkeys a where a.user_id = auth.uid()) then
      case when exists (select 1 from private.verified_sessions v
                        where v.session_id = private.my_session_id() and v.user_id = auth.uid() and v.how = 'passkey')
           then 'ready' else 'passkey' end
    when exists (select 1 from private.start_over_codes c
                 where c.session_id = private.my_session_id() and c.user_id = auth.uid()
                   and c.verified_at is not null and c.expires_at > now())
      then 'ready'
    else 'code'
  end
$$;
revoke execute on function private.start_over_step() from public, anon, authenticated;

-- For the screen (and the server action that sends the code).
create function public.my_start_over_step() returns text
language plpgsql stable security definer set search_path = ''
as $$
begin
  perform private.require_member();
  return private.start_over_step();
end $$;
revoke execute on function public.my_start_over_step() from public, anon;
grant execute on function public.my_start_over_step() to authenticated;

-- -----------------------------------------------------------------------------
-- The notice: kind 'start_over' (device_name = the new device).
-- -----------------------------------------------------------------------------
alter table public.schedule_notices drop constraint schedule_notices_kind_check;
alter table public.schedule_notices add constraint schedule_notices_kind_check
  check (kind in ('change', 'approved', 'name_change', 'device_added', 'start_over'));
alter table public.schedule_notices drop constraint schedule_notices_device_check;
alter table public.schedule_notices add constraint schedule_notices_device_check
  check ((kind in ('device_added', 'start_over')) = (device_name is not null));

-- push_take (migration 31): a start_over notice has no times but is still sent.
create or replace function public.push_take(p_limit integer)
returns table (
  queue_id bigint, user_id uuid, kind text, skip boolean,
  starts_at timestamptz,
  notice_kind text, actor_name text,
  opened jsonb, removed jsonb,
  badge integer, devices jsonb,
  old_name text, new_name text,
  device_name text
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
                or (n.kind not in ('name_change', 'device_added', 'start_over') and isempty(n.opened) and isempty(n.removed))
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
-- start_over (migration 33) + the passkey / code check, every session logged out, the notice.
-- -----------------------------------------------------------------------------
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
  insert into public.user_devices (user_id, public_key, name, wrapped_key, key_version, session_id, secret_box, wrapped_tag)
  values (v_me, p_public_key, v_name, p_wrapped, p_new_version, private.my_session_id(), p_box, p_tag)
  returning id into v_id;
  insert into public.schedule_notices (recipient_id, actor_id, action_id, kind, device_name)
  values (v_me, v_me, gen_random_uuid(), 'start_over', v_name);
  perform private.write_audit('device_start_over', 'device', v_id::text, null, jsonb_build_object('removed', v_n));
  return v_id;
end $$;
