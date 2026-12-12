-- =============================================================================
-- Studental migration 12 (stage D2, 2026-12-13): an optional course per appointment, per person.
--
-- User's idea: booking or editing an appointment can name one of MY courses. Courses are personal,
-- so each participant links their OWN course (my partner's course for the same appointment can
-- differ, and neither sees the other's). A separate table, not a column on
-- appointment_participants, because partners can read each other's participant rows.
--   * appointment_courses: (me, appointment) -> my course. Mine only.
--   * set_appointment_course(appointment, course or null): only for appointments I'm in.
--   * my_appointments_to_review() now also returns my course for each appointment.
-- =============================================================================

create table public.appointment_courses (
  user_id        uuid not null default auth.uid() references auth.users (id) on delete cascade,
  appointment_id uuid not null references public.appointments (id) on delete cascade,
  course_id      uuid not null,
  primary key (user_id, appointment_id),
  -- Only one of MY courses; deleting the course drops the link.
  foreign key (course_id, user_id) references public.courses (id, user_id) on delete cascade
);
create index appointment_courses_course on public.appointment_courses (course_id);

alter table public.appointment_courses enable row level security;
revoke all on public.appointment_courses from anon, authenticated;
grant select on public.appointment_courses to authenticated;
create policy appointment_courses_mine on public.appointment_courses for select to authenticated
  using (user_id = auth.uid() and private.session_ok());

-- Link (or with null, unlink) my course to an appointment I'm in.
create function public.set_appointment_course(p_appointment_id uuid, p_course_id uuid) returns void
language plpgsql security definer set search_path = ''
as $$
begin
  if not private.session_ok() or not exists (
    select 1 from public.appointment_participants
    where appointment_id = p_appointment_id and user_id = auth.uid()
  ) then
    raise exception 'not your appointment' using errcode = 'insufficient_privilege';
  end if;
  if p_course_id is null then
    delete from public.appointment_courses where user_id = auth.uid() and appointment_id = p_appointment_id;
    return;
  end if;
  insert into public.appointment_courses (user_id, appointment_id, course_id)
  values (auth.uid(), p_appointment_id, p_course_id)   -- the composite key refuses a course that isn't mine
  on conflict (user_id, appointment_id) do update set course_id = excluded.course_id;
end $$;

revoke execute on function public.set_appointment_course(uuid, uuid) from public, anon;
grant execute on function public.set_appointment_course(uuid, uuid) to authenticated;

-- Same as migration 11, plus my course.
drop function public.my_appointments_to_review();
create function public.my_appointments_to_review()
returns table (appointment_id uuid, starts_at timestamptz, ends_at timestamptz, title text,
               my_role text, patient_id uuid, patient_code text, course_id uuid)
language sql stable security definer set search_path = ''
as $$
  select a.id, a.starts_at, a.ends_at, a.title, r.key, a.patient_id, pt.code, ac.course_id
  from public.appointments a
  join public.appointment_participants p on p.appointment_id = a.id and p.user_id = auth.uid()
  join public.workspace_roles r on r.id = p.role_id
  left join public.patients pt on pt.id = a.patient_id
  left join public.appointment_courses ac on ac.appointment_id = a.id and ac.user_id = auth.uid()
  where private.session_ok()
    and a.kind = 'patient' and a.status <> 'cancelled' and a.ends_at <= now()
    and not exists (select 1 from public.log_entries l where l.user_id = auth.uid() and l.appointment_id = a.id)
    and not exists (select 1 from public.skipped_appointments s where s.user_id = auth.uid() and s.appointment_id = a.id)
  order by a.starts_at
$$;
revoke execute on function public.my_appointments_to_review() from public, anon;
grant execute on function public.my_appointments_to_review() to authenticated;
