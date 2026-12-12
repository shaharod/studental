-- =============================================================================
-- Studental migration 10 (stage D1, 2026-12-13): courses, requirements, logged procedures.
--
-- PERSONAL data: every row belongs to one user and only that user can see or change it.
-- My partner never reads my courses (not even through a shared workspace).
--
--   * courses:      my courses ("Operative Dentistry 4"), can be archived.
--   * requirements: what a course asks for: a procedure, how many, and the role it counts in
--                   (as main, as assistant, or either).
--   * log_entries:  one row = one procedure I did, on a date, in a role, for one requirement.
--                   No patient, no free text: progress only.
--
-- Ownership across tables uses composite foreign keys (id, user_id): a requirement can only
-- point at MY course and a log entry only at MY requirement, with no extra trigger.
-- Lengths and the biggest count come from app_settings (courses.*, appointment.titleMaxLength).
-- =============================================================================

create type public.requirement_role as enum ('main', 'assistant', 'either');
create type public.log_role as enum ('main', 'assistant');

create table public.courses (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name       text not null,
  archived   boolean not null default false,
  created_at timestamptz not null default now(),
  unique (id, user_id)
);
create index courses_user on public.courses (user_id);

create table public.requirements (
  id             uuid primary key default gen_random_uuid(),
  user_id        uuid not null default auth.uid() references auth.users (id) on delete cascade,
  course_id      uuid not null,
  procedure      text not null,
  required_count integer not null check (required_count > 0),
  counts_as      public.requirement_role not null default 'either',
  created_at     timestamptz not null default now(),
  unique (id, user_id),
  foreign key (course_id, user_id) references public.courses (id, user_id) on delete cascade
);
create index requirements_course on public.requirements (course_id);

create table public.log_entries (
  id             uuid primary key default gen_random_uuid(),
  user_id        uuid not null default auth.uid() references auth.users (id) on delete cascade,
  requirement_id uuid not null,
  performed_on   date not null,
  role           public.log_role not null,
  created_at     timestamptz not null default now(),
  foreign key (requirement_id, user_id) references public.requirements (id, user_id) on delete cascade
);
create index log_entries_requirement on public.log_entries (requirement_id);

-- -----------------------------------------------------------------------------
-- Checks (triggers, because the limits live in app_settings)
-- -----------------------------------------------------------------------------

-- Trimmed, not empty, not longer than the setting.
create function private.clean_text(p_text text, p_max_key text, p_what text) returns text
language plpgsql stable security definer set search_path = ''
as $$
declare v text := btrim(coalesce(p_text, ''));
begin
  if v = '' then
    raise exception '% is required', p_what using errcode = 'invalid_parameter_value';
  end if;
  if char_length(v) > private.setting_int(p_max_key) then
    raise exception '% is too long (max % characters)', p_what, private.setting_int(p_max_key)
      using errcode = 'invalid_parameter_value';
  end if;
  return v;
end $$;

create function private.check_course() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  new.name := private.clean_text(new.name, 'courses.nameMaxLength', 'a course name');
  return new;
end $$;
create trigger courses_check before insert or update on public.courses
  for each row execute function private.check_course();

create function private.check_requirement() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  -- The procedure has the same limit as an appointment title, so the two can be matched later.
  new.procedure := private.clean_text(new.procedure, 'appointment.titleMaxLength', 'a procedure');
  if new.required_count > private.setting_int('courses.maxRequiredCount') then
    raise exception 'the count can be at most %', private.setting_int('courses.maxRequiredCount')
      using errcode = 'invalid_parameter_value';
  end if;
  -- A requirement can't move to another course (its log would silently move with it).
  if tg_op = 'UPDATE' and new.course_id <> old.course_id then
    raise exception 'a requirement can''t move to another course' using errcode = 'invalid_parameter_value';
  end if;
  -- Narrowing the role is refused while logged procedures in the other role exist.
  if tg_op = 'UPDATE' and new.counts_as <> 'either' and exists (
    select 1 from public.log_entries l
    where l.requirement_id = new.id and l.role::text <> new.counts_as::text
  ) then
    raise exception 'some logged procedures were done in the other role' using errcode = 'check_violation';
  end if;
  return new;
end $$;
create trigger requirements_check before insert or update on public.requirements
  for each row execute function private.check_requirement();

create function private.check_log_entry() returns trigger
language plpgsql security definer set search_path = ''
as $$
declare v_counts public.requirement_role;
begin
  if new.performed_on > (now() at time zone private.setting_text('calendar.timeZone'))::date then
    raise exception 'the date can''t be in the future' using errcode = 'invalid_parameter_value';
  end if;
  select counts_as into v_counts from public.requirements where id = new.requirement_id;
  if v_counts is not null and v_counts <> 'either' and v_counts::text <> new.role::text then
    raise exception 'this requirement counts only as %', v_counts using errcode = 'check_violation';
  end if;
  return new;
end $$;
create trigger log_entries_check before insert or update on public.log_entries
  for each row execute function private.check_log_entry();

-- -----------------------------------------------------------------------------
-- Row level security: mine only, logged in properly.
-- -----------------------------------------------------------------------------
alter table public.courses      enable row level security;
alter table public.requirements enable row level security;
alter table public.log_entries  enable row level security;

revoke all on public.courses, public.requirements, public.log_entries from anon, authenticated;
grant select, delete on public.courses, public.requirements, public.log_entries to authenticated;
-- Only the columns a user may set (never user_id, id or created_at).
grant insert (name), update (name, archived) on public.courses to authenticated;
grant insert (course_id, procedure, required_count, counts_as),
      update (procedure, required_count, counts_as) on public.requirements to authenticated;
grant insert (requirement_id, performed_on, role), update (performed_on, role) on public.log_entries to authenticated;

create policy courses_mine on public.courses for all to authenticated
  using (user_id = auth.uid() and private.session_ok())
  with check (user_id = auth.uid() and private.session_ok());
create policy requirements_mine on public.requirements for all to authenticated
  using (user_id = auth.uid() and private.session_ok())
  with check (user_id = auth.uid() and private.session_ok());
create policy log_entries_mine on public.log_entries for all to authenticated
  using (user_id = auth.uid() and private.session_ok())
  with check (user_id = auth.uid() and private.session_ok());

revoke execute on function private.clean_text(text, text, text) from public, anon, authenticated;
