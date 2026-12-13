-- =============================================================================
-- Studental migration 14 (M2-A, user decisions 2026-12-13): invite a partner, join, leave.
--
--   * INVITE: "Add a Partner" makes a one-time link. The link carries a random token; the
--     server keeps only its hash. It works ONCE and expires after invite.expiryMin minutes.
--     A new invite replaces the old one. No approval step: the inviter sees who joined and
--     can remove them.
--   * JOIN (the person who opens the link): their free time and their patient codes move
--     into the inviter's calendar (workspace). Patients stay THEIRS: only they see the list.
--     Refused while they still have a partner or an upcoming appointment.
--   * LEAVE / REMOVE: nothing done together disappears.
--       - Past appointments stay where they are; everyone who took part keeps reading them
--         (calendar history, courses, "Procedures I Assisted"), even after leaving.
--       - Each UPCOMING joint appointment stays with its main; the other person is taken out.
--       - The one who leaves gets a fresh calendar of their own and takes along their free
--         time, their patient codes and the upcoming appointments where they are the main.
--   * Reading: appointments, their participants, their patient's code and the other person's
--     name are visible to everyone IN the appointment, whatever calendar it lives in.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- Invites
-- -----------------------------------------------------------------------------
create table public.workspace_invites (
  id           uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  created_by   uuid not null references auth.users (id) on delete cascade,
  token_hash   bytea not null unique,           -- sha256 of the token; the token itself is never stored
  expires_at   timestamptz not null,
  used_by      uuid references auth.users (id) on delete set null,
  used_at      timestamptz,
  created_at   timestamptz not null default now()
);
create index workspace_invites_workspace on public.workspace_invites (workspace_id);

-- Nobody reads or writes invites directly: only the functions below.
alter table public.workspace_invites enable row level security;
revoke all on public.workspace_invites from anon, authenticated;

create function private.invite_hash(p_token text) returns bytea
language sql immutable set search_path = ''
as $$ select extensions.digest(convert_to(coalesce(p_token, ''), 'UTF8'), 'sha256') $$;

-- Number of active members in a workspace.
create function private.active_members(p_workspace_id uuid) returns integer
language sql stable security definer set search_path = ''
as $$
  select count(*)::integer from public.workspace_members
  where workspace_id = p_workspace_id and status = 'active'
$$;

-- The calendar's other active member (my partner), or null.
create function private.partner_in(p_workspace_id uuid, p_me uuid) returns uuid
language sql stable security definer set search_path = ''
as $$
  select user_id from public.workspace_members
  where workspace_id = p_workspace_id and status = 'active' and user_id <> p_me
  order by joined_at limit 1
$$;

-- Make a new invite for my calendar and return its token (shown once, inside the link).
-- Any older invite of my calendar that wasn't used is dropped.
create function public.create_partner_invite() returns text
language plpgsql security definer set search_path = ''
as $$
declare
  v_ws    uuid := private.require_member();
  v_token text;
begin
  if private.active_members(v_ws) >= private.setting_int('members.max') then
    raise exception 'you already have a partner' using errcode = 'check_violation';
  end if;
  delete from public.workspace_invites where workspace_id = v_ws and used_at is null;
  -- 128 random bits, URL-safe.
  v_token := rtrim(translate(encode(extensions.gen_random_bytes(16), 'base64'), '+/', '-_'), '=');
  insert into public.workspace_invites (workspace_id, created_by, token_hash, expires_at)
  values (v_ws, auth.uid(), private.invite_hash(v_token),
          now() + make_interval(mins => private.setting_int('invite.expiryMin')));
  perform private.write_audit('create', 'invite', null, v_ws);
  return v_token;
end $$;

-- My calendar's open invite: when it expires (null = none open).
create function public.my_open_invite_expires_at() returns timestamptz
language sql stable security definer set search_path = ''
as $$
  select max(expires_at) from public.workspace_invites
  where workspace_id = private.current_workspace_id() and used_at is null and expires_at > now()
    and private.session_ok()
$$;

-- What a link leads to, before joining: who invited me, and whether it still works.
--   status: ok | invalid | used | expired | own (my own link) | has_partner (I have a partner already)
--         | full (the inviter has a partner already)
create function public.partner_invite_info(p_token text)
returns table (status text, inviter_name text)
language plpgsql stable security definer set search_path = ''
as $$
declare
  v_ws  uuid := private.require_member();
  v_inv public.workspace_invites;
  v_name text;
begin
  select * into v_inv from public.workspace_invites where token_hash = private.invite_hash(p_token);
  if not found then
    return query select 'invalid'::text, null::text;
    return;
  end if;
  select display_name into v_name from public.profiles where user_id = v_inv.created_by;
  return query select
    case
      when v_inv.used_at is not null then 'used'
      when v_inv.expires_at <= now() then 'expired'
      when v_inv.workspace_id = v_ws then 'own'
      when private.active_members(v_ws) > 1 then 'has_partner'
      when private.active_members(v_inv.workspace_id) >= private.setting_int('members.max') then 'full'
      else 'ok'
    end,
    v_name;
end $$;

-- Join the calendar of the person who invited me.
create function public.join_partner(p_token text) returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_me     uuid := auth.uid();
  v_old    uuid := private.require_member();
  v_inv    public.workspace_invites;
  v_target uuid;
  r        record;
begin
  select * into v_inv from public.workspace_invites
  where token_hash = private.invite_hash(p_token)
  for update;   -- one join per invite, even if two people try at the same moment
  if not found then
    raise exception 'this invite link is not valid' using errcode = 'invalid_parameter_value';
  end if;
  if v_inv.used_at is not null then
    raise exception 'this invite link was already used' using errcode = 'invalid_parameter_value';
  end if;
  if v_inv.expires_at <= now() then
    raise exception 'this invite link has expired' using errcode = 'invalid_parameter_value';
  end if;
  v_target := v_inv.workspace_id;
  if v_target = v_old then
    raise exception 'this is your own invite link' using errcode = 'invalid_parameter_value';
  end if;
  if private.active_members(v_old) > 1 then
    raise exception 'leave your current partner first' using errcode = 'check_violation';
  end if;
  -- No appointments without a partner exist for now (user, 2026-12-13); if one does, refuse.
  if exists (
    select 1 from public.appointment_participants p
    join public.appointments a on a.id = p.appointment_id
    where p.user_id = v_me and a.status = 'scheduled' and a.ends_at > now()
  ) then
    raise exception 'cancel your upcoming appointments before joining' using errcode = 'check_violation';
  end if;

  -- My free time moves along (all of it: past blocks are harmless and keep the history whole).
  update public.availability set workspace_id = v_target where user_id = v_me;

  -- My patient codes move along, still mine. A code already used there gets a new one
  -- (names on my devices are kept by patient id, so they follow).
  for r in select id, code from public.patients where workspace_id = v_old and owner_user_id = v_me loop
    if exists (select 1 from public.patients where workspace_id = v_target and code = r.code) then
      update public.patients set workspace_id = v_target, code = private.new_patient_code(v_target) where id = r.id;
    else
      update public.patients set workspace_id = v_target where id = r.id;
    end if;
  end loop;

  -- Out of my old calendar (it may be left with no one: it only keeps my past appointments).
  perform set_config('studental.allow_empty_workspace', 'on', true);
  update public.workspace_members set status = 'removed' where workspace_id = v_old and user_id = v_me;
  perform set_config('studental.allow_empty_workspace', '', true);
  -- An old calendar with nothing in it is deleted.
  if not exists (select 1 from public.appointments where workspace_id = v_old) then
    delete from public.workspaces where id = v_old;
  end if;

  -- Into the new one (the member limit trigger still guards the maximum).
  insert into public.workspace_members (workspace_id, user_id, status)
  values (v_target, v_me, 'active')
  on conflict (workspace_id, user_id) do update set status = 'active', joined_at = now();

  update public.workspace_invites set used_by = v_me, used_at = now() where id = v_inv.id;
  perform private.write_audit('join', 'workspace', v_target::text, v_target);
end $$;

-- The last active member may leave a calendar only from inside join_partner / leaving.
create or replace function private.keep_one_active_member() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if coalesce(current_setting('studental.allow_empty_workspace', true), '') = 'on' then
    return new;
  end if;
  if old.status = 'active' and new.status <> 'active' and not exists (
    select 1 from public.workspace_members
    where workspace_id = old.workspace_id and status = 'active' and user_id <> old.user_id
  ) then
    raise exception 'a workspace must keep at least one active member'
      using errcode = 'check_violation';
  end if;
  return new;
end $$;

-- -----------------------------------------------------------------------------
-- Leaving
-- -----------------------------------------------------------------------------

-- Takes p_leaver out of their shared calendar (see the top of this file for the rules).
create function private.split_partnership(p_leaver uuid) returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_ws      uuid;
  v_new     uuid;
  v_other   uuid;
  v_name    text;
  v_main    uuid;
  r         record;
begin
  select workspace_id into v_ws from public.workspace_members
  where user_id = p_leaver and status = 'active';
  if v_ws is null or private.active_members(v_ws) < 2 then
    raise exception 'you have no partner' using errcode = 'check_violation';
  end if;
  v_other := private.partner_in(v_ws, p_leaver);

  -- A fresh calendar for the one leaving (like at sign-up).
  select display_name into v_name from public.profiles where user_id = p_leaver;
  insert into public.workspaces (name, owner_user_id)
  values (coalesce(v_name, 'Student'), p_leaver)
  returning id into v_new;
  insert into public.workspace_roles (workspace_id, key, label, counts_as) values
    (v_new, 'main', 'Main', 'main'),
    (v_new, 'assistant', 'Assistant', 'assistant');
  v_main := private.role_id(v_new, 'main');

  -- Upcoming appointments with me in them.
  for r in
    select a.id, a.owner_user_id from public.appointments a
    join public.appointment_participants p on p.appointment_id = a.id and p.user_id = p_leaver
    where a.workspace_id = v_ws and a.status = 'scheduled' and a.starts_at > now()
  loop
    if r.owner_user_id = p_leaver then
      -- I'm the main: it comes with me, alone.
      delete from public.appointment_courses where appointment_id = r.id and user_id <> p_leaver;
      delete from public.appointment_participants where appointment_id = r.id and user_id <> p_leaver;
      update public.appointments set workspace_id = v_new where id = r.id;
      update public.appointment_participants set workspace_id = v_new, role_id = v_main
      where appointment_id = r.id and user_id = p_leaver;
    else
      -- My partner is the main: it stays with them, without me.
      delete from public.appointment_courses where appointment_id = r.id and user_id = p_leaver;
      delete from public.appointment_participants where appointment_id = r.id and user_id = p_leaver;
    end if;
  end loop;

  -- My free time and my patient codes come with me (the new calendar is empty: no code clashes).
  update public.availability set workspace_id = v_new where user_id = p_leaver;
  update public.patients set workspace_id = v_new where workspace_id = v_ws and owner_user_id = p_leaver;

  -- Open invites of the old calendar are dropped; the one staying keeps it (and owns it).
  delete from public.workspace_invites where workspace_id = v_ws and used_at is null;
  update public.workspaces set owner_user_id = v_other where id = v_ws and owner_user_id = p_leaver;

  update public.workspace_members set status = 'removed' where workspace_id = v_ws and user_id = p_leaver;
  insert into public.workspace_members (workspace_id, user_id, status) values (v_new, p_leaver, 'active');

  perform private.write_audit('leave', 'workspace', v_ws::text, v_ws, jsonb_build_object('user_id', p_leaver));
end $$;

-- I leave my partner.
create function public.leave_partner() returns void
language plpgsql security definer set search_path = ''
as $$
begin
  perform private.require_member();
  perform private.split_partnership(auth.uid());
end $$;

-- I remove my partner (exactly as if they had left).
create function public.remove_partner() returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_ws      uuid := private.require_member();
  v_partner uuid := private.partner_in(v_ws, auth.uid());
begin
  if v_partner is null then
    raise exception 'you have no partner' using errcode = 'check_violation';
  end if;
  perform private.split_partnership(v_partner);
end $$;

-- For the warning before leaving: upcoming appointments my partner and I share.
create function public.upcoming_with_partner() returns integer
language sql stable security definer set search_path = ''
as $$
  select count(*)::integer
  from public.appointments a
  join public.appointment_participants me on me.appointment_id = a.id and me.user_id = auth.uid()
  join public.appointment_participants them on them.appointment_id = a.id and them.user_id <> auth.uid()
  where private.session_ok() and a.workspace_id = private.current_workspace_id()
    and a.status = 'scheduled' and a.starts_at > now()
$$;

-- -----------------------------------------------------------------------------
-- Reading: what I took part in stays readable after leaving.
-- -----------------------------------------------------------------------------

-- True if I'm (or was) in this appointment.
create function private.is_participant(p_appointment_id uuid) returns boolean
language sql stable security definer set search_path = ''
as $$
  select private.session_ok() and exists (
    select 1 from public.appointment_participants
    where appointment_id = p_appointment_id and user_id = auth.uid()
  )
$$;

-- True if this patient is in an appointment I'm (or was) in.
create function private.in_my_appointment_patient(p_patient_id uuid) returns boolean
language sql stable security definer set search_path = ''
as $$
  select private.session_ok() and exists (
    select 1 from public.appointments a
    join public.appointment_participants p on p.appointment_id = a.id and p.user_id = auth.uid()
    where a.patient_id = p_patient_id
  )
$$;

-- True if this person and I are (or were) in the same appointment.
create function private.shares_appointment_with(p_user_id uuid) returns boolean
language sql stable security definer set search_path = ''
as $$
  select private.session_ok() and exists (
    select 1 from public.appointment_participants mine
    join public.appointment_participants theirs on theirs.appointment_id = mine.appointment_id
    where mine.user_id = auth.uid() and theirs.user_id = p_user_id
  )
$$;

drop policy appointments_select on public.appointments;
create policy appointments_select on public.appointments for select to authenticated
  using (private.is_active_member(workspace_id) or private.is_participant(id));

drop policy participants_select on public.appointment_participants;
create policy participants_select on public.appointment_participants for select to authenticated
  using (private.is_active_member(workspace_id) or private.is_participant(appointment_id));

drop policy patients_select on public.patients;
create policy patients_select on public.patients for select to authenticated
  using (private.is_active_member(workspace_id) or private.in_my_appointment_patient(id));

drop policy profiles_select on public.profiles;
create policy profiles_select on public.profiles for select to authenticated
  using (private.shares_workspace_with(user_id) or private.shares_appointment_with(user_id));

-- Role names (Main / Assistant) are not private: needed to read old appointments' roles.
drop policy workspace_roles_select on public.workspace_roles;
create policy workspace_roles_select on public.workspace_roles for select to authenticated
  using (private.session_ok());

-- -----------------------------------------------------------------------------
-- Grants
-- -----------------------------------------------------------------------------
revoke execute on all functions in schema private from public, anon;
grant execute on function private.is_participant(uuid), private.in_my_appointment_patient(uuid),
  private.shares_appointment_with(uuid) to authenticated;

revoke execute on function
  public.create_partner_invite(), public.my_open_invite_expires_at(), public.partner_invite_info(text),
  public.join_partner(text), public.leave_partner(), public.remove_partner(), public.upcoming_with_partner()
from public, anon;
grant execute on function
  public.create_partner_invite(), public.my_open_invite_expires_at(), public.partner_invite_info(text),
  public.join_partner(text), public.leave_partner(), public.remove_partner(), public.upcoming_with_partner()
to authenticated;
