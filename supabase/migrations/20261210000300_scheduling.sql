-- =============================================================================
-- Studental migration 3: scheduling
--   * availability: each member's free time, per date
--   * patients: ONLY a random code per patient (names/phones stay on the owner's device)
--   * appointments + participants, with no double-booking enforced by the database
--   * functions the app calls (clients can't write these tables directly)
-- =============================================================================

-- -----------------------------------------------------------------------------
-- Helpers
-- -----------------------------------------------------------------------------

-- The caller's active workspace (a user is in one workspace at a time).
create function private.current_workspace_id() returns uuid
language sql stable security definer set search_path = ''
as $$
  select workspace_id from public.workspace_members
  where user_id = auth.uid() and status = 'active'
  limit 1
$$;

-- Raises unless the caller is logged in properly and in a workspace. Returns the workspace.
create function private.require_member() returns uuid
language plpgsql stable security definer set search_path = ''
as $$
declare v_ws uuid;
begin
  if not private.session_ok() then
    raise exception 'not logged in' using errcode = 'insufficient_privilege';
  end if;
  v_ws := private.current_workspace_id();
  if v_ws is null then
    raise exception 'no active workspace' using errcode = 'insufficient_privilege';
  end if;
  return v_ws;
end $$;

-- True if a time sits on the calendar grid (e.g. every 15 minutes), in local time.
create function private.on_grid(p_ts timestamptz) returns boolean
language plpgsql stable security definer set search_path = ''
as $$
declare v_local timestamp := p_ts at time zone private.setting_text('calendar.timeZone');
begin
  return extract(second from v_local) = 0
     and (extract(hour from v_local) * 60 + extract(minute from v_local))::integer
         % private.setting_int('appointment.gridMin') = 0;
end $$;

create function private.assert_valid_range(p_start timestamptz, p_end timestamptz) returns void
language plpgsql stable security definer set search_path = ''
as $$
begin
  if p_start is null or p_end is null or p_end <= p_start then
    raise exception 'the end must be after the start' using errcode = 'invalid_parameter_value';
  end if;
  if not private.on_grid(p_start) or not private.on_grid(p_end) then
    raise exception 'times must be on the % minute grid', private.setting_int('appointment.gridMin')
      using errcode = 'invalid_parameter_value';
  end if;
end $$;

-- -----------------------------------------------------------------------------
-- Availability
-- -----------------------------------------------------------------------------
create table public.availability (
  id           uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  user_id      uuid not null references auth.users (id) on delete cascade,
  during       tstzrange not null check (
    not isempty(during) and lower_inc(during) and not upper_inc(during)
    and not lower_inf(during) and not upper_inf(during)
  ),
  -- A member's own free-time blocks never overlap (they are merged when added).
  constraint availability_no_self_overlap exclude using gist (user_id with =, during with &&)
);

-- -----------------------------------------------------------------------------
-- Patients: a code only. No name, no phone (plan revision 2).
-- -----------------------------------------------------------------------------
create table public.patients (
  id            uuid primary key default gen_random_uuid(),
  workspace_id  uuid not null references public.workspaces (id) on delete cascade,
  owner_user_id uuid not null references auth.users (id) on delete cascade,
  code          text not null,
  created_at    timestamptz not null default now(),
  unique (workspace_id, code)
);

create function private.new_patient_code(p_workspace_id uuid) returns text
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_alphabet text := private.setting_text('patients.codeAlphabet');
  v_length   integer := private.setting_int('patients.codeLength');
  v_code     text;
  v_bytes    bytea;
begin
  loop
    v_bytes := extensions.gen_random_bytes(v_length);
    v_code := private.setting_text('patients.codePrefix');
    for i in 0 .. v_length - 1 loop
      v_code := v_code || substr(v_alphabet, (get_byte(v_bytes, i) % length(v_alphabet)) + 1, 1);
    end loop;
    exit when not exists (
      select 1 from public.patients where workspace_id = p_workspace_id and code = v_code
    );
  end loop;
  return v_code;
end $$;

create function private.create_patient_for(p_workspace_id uuid, p_owner uuid) returns uuid
language sql volatile security definer set search_path = ''
as $$
  insert into public.patients (workspace_id, owner_user_id, code)
  values (p_workspace_id, p_owner, private.new_patient_code(p_workspace_id))
  returning id
$$;

-- -----------------------------------------------------------------------------
-- Appointments and participants
-- -----------------------------------------------------------------------------
create type public.appointment_kind as enum ('patient', 'personal');
create type public.appointment_status as enum ('scheduled', 'cancelled', 'done');

create table public.appointments (
  id               uuid primary key default gen_random_uuid(),
  workspace_id     uuid not null references public.workspaces (id) on delete cascade,
  kind             public.appointment_kind not null,
  -- patient appointment: the MAIN member (owns the patient). personal: the creator.
  owner_user_id    uuid not null references auth.users (id) on delete cascade,
  patient_id       uuid references public.patients (id) on delete restrict,
  starts_at        timestamptz not null,
  ends_at          timestamptz not null,
  status           public.appointment_status not null default 'scheduled',
  reminder_sent_at timestamptz,          -- for future reminders, unused for now
  created_by       uuid not null references auth.users (id),
  created_at       timestamptz not null default now(),
  check (ends_at > starts_at),
  check ((kind = 'patient') = (patient_id is not null))
);
create index appointments_workspace_time on public.appointments (workspace_id, starts_at);

create table public.appointment_participants (
  appointment_id uuid not null references public.appointments (id) on delete cascade,
  workspace_id   uuid not null references public.workspaces (id) on delete cascade,
  user_id        uuid not null references auth.users (id) on delete cascade,
  role_id        uuid not null references public.workspace_roles (id),
  during         tstzrange not null,   -- copied from the appointment by a trigger
  is_active      boolean not null default true,
  primary key (appointment_id, user_id),
  -- THE no-double-booking rule: one person can't be in two active appointments at once.
  constraint participants_no_double_booking
    exclude using gist (user_id with =, during with &&) where (is_active)
);

-- Grid and length rules, checked on every insert/update, whatever the source.
create function private.check_appointment_times() returns trigger
language plpgsql security definer set search_path = ''
as $$
declare v_minutes integer;
begin
  perform private.assert_valid_range(new.starts_at, new.ends_at);
  v_minutes := extract(epoch from new.ends_at - new.starts_at)::integer / 60;
  if v_minutes < private.setting_int('appointment.minDurationMin')
     or v_minutes > private.setting_int('appointment.maxDurationMin') then
    raise exception 'appointment length must be between % and % minutes',
      private.setting_int('appointment.minDurationMin'), private.setting_int('appointment.maxDurationMin')
      using errcode = 'invalid_parameter_value';
  end if;
  return new;
end $$;

create trigger appointments_check_times
  before insert or update of starts_at, ends_at on public.appointments
  for each row execute function private.check_appointment_times();

-- Keep participants' time and active flag in step with the appointment. Because the
-- no-double-booking constraint lives on participants, moving or resizing an
-- appointment into someone's other appointment fails right here.
create function private.sync_participants() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  update public.appointment_participants
  set during = tstzrange(new.starts_at, new.ends_at, '[)'),
      is_active = (new.status <> 'cancelled')
  where appointment_id = new.id;
  return new;
end $$;

create trigger appointments_sync_participants
  after update of starts_at, ends_at, status on public.appointments
  for each row execute function private.sync_participants();

-- Patient appointments: every participant must have marked that time as available.
-- Also applies the optional "workspace-wide" no-overlap setting.
create function private.assert_appointment_allowed(p_appointment_id uuid) returns void
language plpgsql stable security definer set search_path = ''
as $$
declare
  v_appt public.appointments;
  v_missing text;
begin
  select * into v_appt from public.appointments where id = p_appointment_id;

  if v_appt.kind = 'patient' then
    select string_agg(pr.display_name, ', ') into v_missing
    from public.appointment_participants p
    join public.profiles pr on pr.user_id = p.user_id
    where p.appointment_id = p_appointment_id and p.is_active
      and not exists (
        select 1 from public.availability a
        where a.user_id = p.user_id and a.during @> p.during
      );
    if v_missing is not null then
      raise exception 'not available at that time: %', v_missing using errcode = 'check_violation';
    end if;
  end if;

  if private.setting_text('appointment.noOverlapScope') = 'workspace' and exists (
    select 1 from public.appointments o
    where o.workspace_id = v_appt.workspace_id and o.id <> v_appt.id and o.status <> 'cancelled'
      and tstzrange(o.starts_at, o.ends_at, '[)') && tstzrange(v_appt.starts_at, v_appt.ends_at, '[)')
  ) then
    raise exception 'another appointment in this workspace overlaps' using errcode = 'exclusion_violation';
  end if;
end $$;

create function private.role_id(p_workspace_id uuid, p_key text) returns uuid
language sql stable security definer set search_path = ''
as $$ select id from public.workspace_roles where workspace_id = p_workspace_id and key = p_key $$;

-- -----------------------------------------------------------------------------
-- Functions the app calls
-- -----------------------------------------------------------------------------

-- Add free time. Touching or overlapping blocks are merged into one.
create function public.add_availability(p_start timestamptz, p_end timestamptz) returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_ws  uuid := private.require_member();
  v_new tstzrange;
  v_merged tstzrange;
begin
  perform private.assert_valid_range(p_start, p_end);
  v_new := tstzrange(p_start, p_end, '[)');

  select tstzrange(least(min(lower(during)), lower(v_new)), greatest(max(upper(during)), upper(v_new)), '[)')
  into v_merged
  from public.availability
  where user_id = auth.uid() and (during && v_new or during -|- v_new);

  delete from public.availability
  where user_id = auth.uid() and (during && v_new or during -|- v_new);

  insert into public.availability (workspace_id, user_id, during)
  values (v_ws, auth.uid(), coalesce(v_merged, v_new));
end $$;

-- Remove free time. Refused if you have a patient appointment in that time.
create function public.remove_availability(p_start timestamptz, p_end timestamptz) returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_ws  uuid := private.require_member();
  v_cut tstzrange;
  r     record;
begin
  perform private.assert_valid_range(p_start, p_end);
  v_cut := tstzrange(p_start, p_end, '[)');

  if exists (
    select 1 from public.appointment_participants p
    join public.appointments a on a.id = p.appointment_id
    where p.user_id = auth.uid() and p.is_active and a.kind = 'patient' and p.during && v_cut
  ) then
    raise exception 'you have an appointment in that time' using errcode = 'check_violation';
  end if;

  for r in
    select id, during from public.availability
    where user_id = auth.uid() and during && v_cut
    for update
  loop
    delete from public.availability where id = r.id;
    if lower(r.during) < lower(v_cut) then
      insert into public.availability (workspace_id, user_id, during)
      values (v_ws, auth.uid(), tstzrange(lower(r.during), lower(v_cut), '[)'));
    end if;
    if upper(r.during) > upper(v_cut) then
      insert into public.availability (workspace_id, user_id, during)
      values (v_ws, auth.uid(), tstzrange(upper(v_cut), upper(r.during), '[)'));
    end if;
  end loop;
end $$;

-- A new patient code, owned by the caller. Returns the new patient's id.
create function public.create_patient() returns uuid
language plpgsql security definer set search_path = ''
as $$
declare v_ws uuid := private.require_member();
begin
  return private.create_patient_for(v_ws, auth.uid());
end $$;

-- Create an appointment.
--   personal: only the caller, no patient, no availability needed.
--   patient:  caller as main (their patient) or as assistant (the partner's patient).
--             p_patient_id null = create a new patient code for the main member.
--             p_with_partner = also book the other member in the other role.
create function public.create_appointment(
  p_kind text, p_start timestamptz, p_end timestamptz,
  p_my_role text default 'main', p_patient_id uuid default null, p_with_partner boolean default true
) returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  v_ws      uuid := private.require_member();
  v_me      uuid := auth.uid();
  v_partner uuid;
  v_main    uuid;
  v_asst    uuid;
  v_patient uuid := p_patient_id;
  v_id      uuid;
begin
  if p_kind not in ('patient', 'personal') then
    raise exception 'unknown appointment kind' using errcode = 'invalid_parameter_value';
  end if;
  if p_my_role not in ('main', 'assistant') then
    raise exception 'unknown role' using errcode = 'invalid_parameter_value';
  end if;

  if p_kind = 'personal' then
    insert into public.appointments (workspace_id, kind, owner_user_id, starts_at, ends_at, created_by)
    values (v_ws, 'personal', v_me, p_start, p_end, v_me)
    returning id into v_id;
    insert into public.appointment_participants (appointment_id, workspace_id, user_id, role_id, during)
    values (v_id, v_ws, v_me, private.role_id(v_ws, 'main'), tstzrange(p_start, p_end, '[)'));
    return v_id;
  end if;

  -- The partner: the first other active member (workspaces have at most members.max).
  select user_id into v_partner from public.workspace_members
  where workspace_id = v_ws and status = 'active' and user_id <> v_me
  order by joined_at limit 1;

  if p_my_role = 'main' then
    v_main := v_me;
    v_asst := case when p_with_partner then v_partner end;
  else
    if v_partner is null then
      raise exception 'you need a partner to be the assistant' using errcode = 'invalid_parameter_value';
    end if;
    v_main := v_partner;
    v_asst := v_me;
  end if;

  if v_patient is null then
    v_patient := private.create_patient_for(v_ws, v_main);
  elsif not exists (
    select 1 from public.patients where id = v_patient and workspace_id = v_ws and owner_user_id = v_main
  ) then
    raise exception 'that patient does not belong to the main member' using errcode = 'invalid_parameter_value';
  end if;

  insert into public.appointments (workspace_id, kind, owner_user_id, patient_id, starts_at, ends_at, created_by)
  values (v_ws, 'patient', v_main, v_patient, p_start, p_end, v_me)
  returning id into v_id;

  insert into public.appointment_participants (appointment_id, workspace_id, user_id, role_id, during)
  values (v_id, v_ws, v_main, private.role_id(v_ws, 'main'), tstzrange(p_start, p_end, '[)'));
  if v_asst is not null then
    insert into public.appointment_participants (appointment_id, workspace_id, user_id, role_id, during)
    values (v_id, v_ws, v_asst, private.role_id(v_ws, 'assistant'), tstzrange(p_start, p_end, '[)'));
  end if;

  perform private.assert_appointment_allowed(v_id);
  return v_id;
end $$;

-- Move or resize. Any participant may do it; the same rules apply as on creation.
create function public.move_appointment(p_id uuid, p_start timestamptz, p_end timestamptz) returns void
language plpgsql security definer set search_path = ''
as $$
declare v_ws uuid := private.require_member();
begin
  if not exists (
    select 1 from public.appointment_participants
    where appointment_id = p_id and user_id = auth.uid() and workspace_id = v_ws
  ) then
    raise exception 'not your appointment' using errcode = 'insufficient_privilege';
  end if;
  update public.appointments set starts_at = p_start, ends_at = p_end
  where id = p_id and status = 'scheduled';
  if not found then
    raise exception 'only scheduled appointments can be moved' using errcode = 'invalid_parameter_value';
  end if;
  perform private.assert_appointment_allowed(p_id);
end $$;

create function public.cancel_appointment(p_id uuid) returns void
language plpgsql security definer set search_path = ''
as $$
declare v_ws uuid := private.require_member();
begin
  if not exists (
    select 1 from public.appointment_participants
    where appointment_id = p_id and user_id = auth.uid() and workspace_id = v_ws
  ) then
    raise exception 'not your appointment' using errcode = 'insufficient_privilege';
  end if;
  update public.appointments set status = 'cancelled' where id = p_id;
end $$;

-- -----------------------------------------------------------------------------
-- Row-level security: members can READ their workspace's rows. All writes go
-- through the functions above (no direct insert/update/delete for clients).
-- -----------------------------------------------------------------------------
alter table public.availability             enable row level security;
alter table public.patients                 enable row level security;
alter table public.appointments             enable row level security;
alter table public.appointment_participants enable row level security;

revoke all on public.availability, public.patients, public.appointments,
              public.appointment_participants from anon, authenticated;
grant select on public.availability, public.patients, public.appointments,
                public.appointment_participants to authenticated;

create policy availability_select on public.availability for select to authenticated
  using (private.is_active_member(workspace_id));
create policy patients_select on public.patients for select to authenticated
  using (private.is_active_member(workspace_id));
create policy appointments_select on public.appointments for select to authenticated
  using (private.is_active_member(workspace_id));
create policy participants_select on public.appointment_participants for select to authenticated
  using (private.is_active_member(workspace_id));

revoke execute on all functions in schema private from public, anon;
revoke execute on function
  public.add_availability(timestamptz, timestamptz),
  public.remove_availability(timestamptz, timestamptz),
  public.create_patient(),
  public.create_appointment(text, timestamptz, timestamptz, text, uuid, boolean),
  public.move_appointment(uuid, timestamptz, timestamptz),
  public.cancel_appointment(uuid)
from public, anon;
grant execute on function
  public.add_availability(timestamptz, timestamptz),
  public.remove_availability(timestamptz, timestamptz),
  public.create_patient(),
  public.create_appointment(text, timestamptz, timestamptz, text, uuid, boolean),
  public.move_appointment(uuid, timestamptz, timestamptz),
  public.cancel_appointment(uuid)
to authenticated;
