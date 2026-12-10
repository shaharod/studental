-- =============================================================================
-- Studental migration 5 (user decisions, 2026-12-11):
--   * Every appointment has a TITLE: the procedure ("Composite filling"). Never a patient name.
--     Only the people IN an appointment can read its title (a private booking stays private).
--   * PRIVATE booking: only me, as main, at a time I haven't marked as free. My free time
--     is not changed. Only allowed when asked for explicitly (p_private).
--   * MOVING an appointment that has only one person in it never needs free time.
--     With two people, both must still be free at the new time.
--   * "Mark me free and book" (migration 4) is replaced: the app now marks the time free
--     first ("Book with <partner>") or books privately, so that function is dropped.
-- =============================================================================

drop function public.create_appointment_marking_me_free(text, timestamptz, timestamptz, text, uuid, boolean);

-- -----------------------------------------------------------------------------
-- Title
-- -----------------------------------------------------------------------------
alter table public.appointments add column title text;

-- Clients may read every appointment column EXCEPT the title (the partner needs times to
-- know when I'm busy, but not what I'm doing). Titles come from the functions below.
revoke select on public.appointments from authenticated;
grant select (id, workspace_id, kind, owner_user_id, patient_id, starts_at, ends_at, status,
              reminder_sent_at, created_by, created_at)
  on public.appointments to authenticated;

-- A cleaned-up title: trimmed, not empty, not too long (appointment.titleMaxLength).
create function private.clean_title(p_title text) returns text
language plpgsql stable security definer set search_path = ''
as $$
declare v text := btrim(coalesce(p_title, ''));
begin
  if v = '' then
    raise exception 'a title (the procedure) is required' using errcode = 'invalid_parameter_value';
  end if;
  if char_length(v) > private.setting_int('appointment.titleMaxLength') then
    raise exception 'title is too long (max % characters)', private.setting_int('appointment.titleMaxLength')
      using errcode = 'invalid_parameter_value';
  end if;
  return v;
end $$;

-- Titles of the appointments I'm in, between two times.
create function public.my_appointment_titles(p_from timestamptz, p_to timestamptz)
returns table (appointment_id uuid, title text)
language sql stable security definer set search_path = ''
as $$
  select a.id, a.title
  from public.appointments a
  join public.appointment_participants p on p.appointment_id = a.id and p.user_id = auth.uid()
  where a.starts_at < p_to and a.ends_at > p_from and a.title is not null
$$;

-- Titles I've used before (in appointments I'm in), most used first: suggestions for new bookings.
create function public.my_past_titles() returns table (title text)
language sql stable security definer set search_path = ''
as $$
  select a.title
  from public.appointments a
  join public.appointment_participants p on p.appointment_id = a.id and p.user_id = auth.uid()
  where a.title is not null
  group by a.title
  order by count(*) desc, max(a.created_at) desc
$$;

-- Change the title. Any participant may do it.
create function public.rename_appointment(p_id uuid, p_title text) returns void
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
  update public.appointments set title = private.clean_title(p_title) where id = p_id;
end $$;

-- -----------------------------------------------------------------------------
-- Free-time rule, now with an exception: p_free_time_needed = false skips it
-- (private bookings, and moving an appointment that has one person in it).
-- -----------------------------------------------------------------------------
drop function private.assert_appointment_allowed(uuid);
create function private.assert_appointment_allowed(p_appointment_id uuid, p_free_time_needed boolean)
returns void
language plpgsql stable security definer set search_path = ''
as $$
declare
  v_appt public.appointments;
  v_missing text;
begin
  select * into v_appt from public.appointments where id = p_appointment_id;

  if v_appt.kind = 'patient' and p_free_time_needed then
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
revoke execute on function private.assert_appointment_allowed(uuid, boolean) from public, anon;

-- -----------------------------------------------------------------------------
-- Create: now with a title, and an explicit "private" option.
--   p_private: only me, as main, no partner; free time not needed and not changed.
-- -----------------------------------------------------------------------------
drop function public.create_appointment(text, timestamptz, timestamptz, text, uuid, boolean);
create function public.create_appointment(
  p_kind text, p_start timestamptz, p_end timestamptz,
  p_my_role text default 'main', p_patient_id uuid default null, p_with_partner boolean default true,
  p_title text default null, p_private boolean default false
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
  v_title   text := case when p_title is null then null else private.clean_title(p_title) end;
  v_id      uuid;
begin
  if p_kind not in ('patient', 'personal') then
    raise exception 'unknown appointment kind' using errcode = 'invalid_parameter_value';
  end if;
  if p_my_role not in ('main', 'assistant') then
    raise exception 'unknown role' using errcode = 'invalid_parameter_value';
  end if;
  if p_private and (p_my_role <> 'main' or p_with_partner) then
    raise exception 'a private booking is only me, as main' using errcode = 'invalid_parameter_value';
  end if;

  if p_kind = 'personal' then
    insert into public.appointments (workspace_id, kind, owner_user_id, starts_at, ends_at, created_by, title)
    values (v_ws, 'personal', v_me, p_start, p_end, v_me, v_title)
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

  insert into public.appointments (workspace_id, kind, owner_user_id, patient_id, starts_at, ends_at, created_by, title)
  values (v_ws, 'patient', v_main, v_patient, p_start, p_end, v_me, v_title)
  returning id into v_id;

  insert into public.appointment_participants (appointment_id, workspace_id, user_id, role_id, during)
  values (v_id, v_ws, v_main, private.role_id(v_ws, 'main'), tstzrange(p_start, p_end, '[)'));
  if v_asst is not null then
    insert into public.appointment_participants (appointment_id, workspace_id, user_id, role_id, during)
    values (v_id, v_ws, v_asst, private.role_id(v_ws, 'assistant'), tstzrange(p_start, p_end, '[)'));
  end if;

  perform private.assert_appointment_allowed(v_id, not p_private);
  return v_id;
end $$;

-- -----------------------------------------------------------------------------
-- Move: an appointment with only one person in it doesn't need free time.
-- -----------------------------------------------------------------------------
create or replace function public.move_appointment(p_id uuid, p_start timestamptz, p_end timestamptz) returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_ws uuid := private.require_member();
  v_people integer;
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
  select count(*) into v_people from public.appointment_participants where appointment_id = p_id and is_active;
  perform private.assert_appointment_allowed(p_id, v_people > 1);
end $$;

-- -----------------------------------------------------------------------------
-- Who may call what.
-- -----------------------------------------------------------------------------
revoke execute on function private.clean_title(text) from public, anon;
revoke execute on function
  public.create_appointment(text, timestamptz, timestamptz, text, uuid, boolean, text, boolean),
  public.rename_appointment(uuid, text),
  public.my_appointment_titles(timestamptz, timestamptz),
  public.my_past_titles()
from public, anon;
grant execute on function
  public.create_appointment(text, timestamptz, timestamptz, text, uuid, boolean, text, boolean),
  public.rename_appointment(uuid, text),
  public.my_appointment_titles(timestamptz, timestamptz),
  public.my_past_titles()
to authenticated;
