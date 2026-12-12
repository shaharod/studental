-- =============================================================================
-- Studental migration 11 (stage D2, 2026-12-13): past appointments wait for review.
--
-- User's design: my past appointments (ended, not cancelled, I'm in them) pile up under my
-- courses. Nothing counts on its own: I tap Count (a log entry for one requirement) or Skip.
--   * log_entries.appointment_id: the appointment a log came from. One log per appointment
--     per user, so it's never offered twice. Deleting that log sends it back to review.
--   * skipped_appointments: appointments I chose not to count. Mine only.
--   * my_appointments_to_review(): my past patient appointments with neither.
--   * count_appointment / skip_appointment: date and role come from the appointment itself.
-- One decision per appointment: counted in one course (or skipped) = gone from every course.
-- =============================================================================

alter table public.log_entries
  add column appointment_id uuid references public.appointments (id) on delete set null;
create unique index log_entries_one_per_appointment on public.log_entries (user_id, appointment_id)
  where appointment_id is not null;
-- Clients never set it directly: only count_appointment() does (it checks I was in it).
-- (The column grants from migration 10 list the columns clients may write; this one isn't among them.)

create table public.skipped_appointments (
  user_id        uuid not null default auth.uid() references auth.users (id) on delete cascade,
  appointment_id uuid not null references public.appointments (id) on delete cascade,
  skipped_at     timestamptz not null default now(),
  primary key (user_id, appointment_id)
);

alter table public.skipped_appointments enable row level security;
revoke all on public.skipped_appointments from anon, authenticated;
grant select, delete on public.skipped_appointments to authenticated;
create policy skipped_mine on public.skipped_appointments for all to authenticated
  using (user_id = auth.uid() and private.session_ok())
  with check (user_id = auth.uid() and private.session_ok());

-- My past appointment, or an error. Returns my role in it.
create function private.my_past_appointment_role(p_appointment_id uuid) returns text
language plpgsql stable security definer set search_path = ''
as $$
declare v_role text;
begin
  select r.key into v_role
  from public.appointments a
  join public.appointment_participants p on p.appointment_id = a.id and p.user_id = auth.uid()
  join public.workspace_roles r on r.id = p.role_id
  where a.id = p_appointment_id and a.kind = 'patient' and a.status <> 'cancelled' and a.ends_at <= now();
  if v_role is null then
    raise exception 'not one of my past appointments' using errcode = 'insufficient_privilege';
  end if;
  return v_role;
end $$;

-- My past patient appointments that I haven't counted or skipped yet, oldest first.
create function public.my_appointments_to_review()
returns table (appointment_id uuid, starts_at timestamptz, ends_at timestamptz, title text,
               my_role text, patient_id uuid, patient_code text)
language sql stable security definer set search_path = ''
as $$
  select a.id, a.starts_at, a.ends_at, a.title, r.key, a.patient_id, pt.code
  from public.appointments a
  join public.appointment_participants p on p.appointment_id = a.id and p.user_id = auth.uid()
  join public.workspace_roles r on r.id = p.role_id
  left join public.patients pt on pt.id = a.patient_id
  where private.session_ok()
    and a.kind = 'patient' and a.status <> 'cancelled' and a.ends_at <= now()
    and not exists (select 1 from public.log_entries l where l.user_id = auth.uid() and l.appointment_id = a.id)
    and not exists (select 1 from public.skipped_appointments s where s.user_id = auth.uid() and s.appointment_id = a.id)
  order by a.starts_at
$$;

-- Count a past appointment towards one of my requirements: a log entry on the appointment's
-- local date, in my role in it (the log's own checks refuse a role the requirement doesn't take).
create function public.count_appointment(p_appointment_id uuid, p_requirement_id uuid) returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  v_role text;
  v_date date;
  v_id   uuid;
begin
  if not private.session_ok() then
    raise exception 'not logged in' using errcode = 'insufficient_privilege';
  end if;
  v_role := private.my_past_appointment_role(p_appointment_id);
  if not exists (select 1 from public.requirements where id = p_requirement_id and user_id = auth.uid()) then
    raise exception 'not my requirement' using errcode = 'foreign_key_violation';
  end if;
  select (starts_at at time zone private.setting_text('calendar.timeZone'))::date into v_date
  from public.appointments where id = p_appointment_id;

  delete from public.skipped_appointments where user_id = auth.uid() and appointment_id = p_appointment_id;
  insert into public.log_entries (user_id, requirement_id, performed_on, role, appointment_id)
  values (auth.uid(), p_requirement_id, v_date, v_role::public.log_role, p_appointment_id)
  returning id into v_id;
  return v_id;
exception when unique_violation then
  raise exception 'this appointment is already counted' using errcode = 'unique_violation';
end $$;

-- Don't count this past appointment; it won't be offered again.
create function public.skip_appointment(p_appointment_id uuid) returns void
language plpgsql security definer set search_path = ''
as $$
begin
  if not private.session_ok() then
    raise exception 'not logged in' using errcode = 'insufficient_privilege';
  end if;
  perform private.my_past_appointment_role(p_appointment_id);
  insert into public.skipped_appointments (user_id, appointment_id) values (auth.uid(), p_appointment_id)
  on conflict do nothing;
end $$;

revoke execute on function private.my_past_appointment_role(uuid) from public, anon, authenticated;
revoke execute on function public.my_appointments_to_review() from public, anon;
revoke execute on function public.count_appointment(uuid, uuid) from public, anon;
revoke execute on function public.skip_appointment(uuid) from public, anon;
grant execute on function public.my_appointments_to_review() to authenticated;
grant execute on function public.count_appointment(uuid, uuid) to authenticated;
grant execute on function public.skip_appointment(uuid) to authenticated;
