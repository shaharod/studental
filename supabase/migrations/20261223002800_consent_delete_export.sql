-- =============================================================================
-- Studental migration 28 (M5 / L3, 2026-12-22): users' rights and consent.
--
--   1. Consent: "I accept the Privacy Policy and Terms" saved with the version and the time
--      (legal_consents). Sign-up saves it (from the sign-up form, only for the CURRENT version);
--      a new version (legal.version in app_settings) asks again: accept_legal().
--   2. "A former partner": when someone deletes their account, the PAST appointments a partner
--      owns keep their row for the deleted person, with an empty user id (screens show
--      "A former partner"). Same for appointments.created_by ("booked by").
--   3. delete_my_account(): removes everything of mine that the login record's own removal
--      would not (my calendar, patients, appointments I own; me from partners' upcoming
--      appointments, open links and "visible to" lists). The server action then deletes the
--      login record with the admin API, which removes the rest (profile, courses, ...) by cascade.
--   4. my_data_export(): Download My Data. Everything the server keeps about me, as JSON.
--      Patient NAMES and PHONES are not here (the server never has them): the browser adds
--      them from this device.
--
-- The audit log (L4) is written by the app (src/server/admin/audit.ts); its rows keep only the
-- user id (no link to a person once the account is gone) and are removed after audit.keepMonths.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 1. Consent
-- -----------------------------------------------------------------------------
create table public.legal_consents (
  user_id     uuid not null references auth.users (id) on delete cascade,
  version     text not null check (length(version) between 1 and 20),
  accepted_at timestamptz not null default now(),
  primary key (user_id, version)
);
comment on table public.legal_consents is
  'Which version of the Privacy Policy + Terms each user accepted, and when (L3). Written only by functions.';

alter table public.legal_consents enable row level security;
revoke all on public.legal_consents from anon, authenticated;
grant select on public.legal_consents to authenticated;
create policy legal_consents_select on public.legal_consents
  for select to authenticated using (user_id = auth.uid());

-- Sign-up: the form sends legal_version only when the box was ticked. Saved only if it is the
-- current version. A separate trigger (not handle_new_user) so name rules can change that one;
-- its name sorts after on_auth_user_created, so it runs after the profile exists.
create function private.save_signup_consent() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if coalesce(new.raw_user_meta_data ->> 'legal_version', '') = private.setting_text('legal.version') then
    insert into public.legal_consents (user_id, version) values (new.id, private.setting_text('legal.version'))
    on conflict do nothing;
  end if;
  return new;
end $$;

create trigger on_auth_user_created_consent
  after insert on auth.users
  for each row execute function private.save_signup_consent();

-- Did I accept the current version?
create function public.legal_accepted() returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.legal_consents
    where user_id = auth.uid() and version = private.setting_text('legal.version')
  )
$$;

-- "I accept": only the current version (the screen sends the version it showed).
create function public.accept_legal(p_version text) returns void
language plpgsql security definer set search_path = ''
as $$
begin
  if auth.uid() is null then
    raise exception 'not logged in' using errcode = 'insufficient_privilege';
  end if;
  if p_version is distinct from private.setting_text('legal.version') then
    raise exception 'that is not the current version' using errcode = 'check_violation';
  end if;
  insert into public.legal_consents (user_id, version) values (auth.uid(), p_version)
  on conflict do nothing;
end $$;

-- -----------------------------------------------------------------------------
-- 2. "A former partner": an empty user id on past shared appointments
-- -----------------------------------------------------------------------------
-- The primary key can't hold an empty id: a unique rule (which allows it) takes its place.
alter table public.appointment_participants drop constraint appointment_participants_pkey;
alter table public.appointment_participants
  add constraint appointment_participants_appointment_user_key unique (appointment_id, user_id);
alter table public.appointment_participants alter column user_id drop not null;
alter table public.appointment_participants drop constraint appointment_participants_user_id_fkey;
alter table public.appointment_participants
  add constraint appointment_participants_user_id_fkey
  foreign key (user_id) references auth.users (id) on delete set null;
comment on column public.appointment_participants.user_id is
  'Null = a former partner who deleted their account (only on past appointments someone else owns). Since migration 28.';

alter table public.appointments alter column created_by drop not null;
alter table public.appointments drop constraint appointments_created_by_fkey;
alter table public.appointments
  add constraint appointments_created_by_fkey
  foreign key (created_by) references auth.users (id) on delete set null;
comment on column public.appointments.created_by is
  'Who booked it. Null = a former partner who deleted their account. Since migration 28.';

-- -----------------------------------------------------------------------------
-- 3. Delete My Account (the app part; the login record goes next, by the admin API)
-- -----------------------------------------------------------------------------
create function public.delete_my_account() returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_me    uuid := auth.uid();
  v_email text := lower(coalesce(auth.jwt() ->> 'email', ''));
begin
  if not private.session_ok() then
    raise exception 'not logged in' using errcode = 'insufficient_privilege';
  end if;

  -- Partners' UPCOMING appointments (and waiting requests): I leave them, as when a partner is
  -- removed. Their PAST ones keep my row; the login record's removal empties its user id.
  delete from public.appointment_courses ac
  using public.appointments a
  where ac.appointment_id = a.id and ac.user_id = v_me and a.owner_user_id <> v_me
    and a.status in ('scheduled', 'requested') and a.ends_at > now();
  delete from public.appointment_participants p
  using public.appointments a
  where p.appointment_id = a.id and p.user_id = v_me and a.owner_user_id <> v_me
    and a.status in ('scheduled', 'requested') and a.ends_at > now();

  -- Partners' open booking links that offer time with me stop.
  update public.booking_links set status = 'cancelled'
  where status = 'open' and partner_user_id = v_me;

  -- Me out of partners' "visible to" lists and Show settings.
  update public.availability set visible_to = array_remove(visible_to, v_me)
  where v_me = any (visible_to);
  update public.week_template_rows set visible_to = array_remove(visible_to, v_me)
  where v_me = any (visible_to);
  update public.calendar_show
  set hidden_shared = array_remove(hidden_shared, v_me), hidden_with = array_remove(hidden_with, v_me)
  where v_me = any (hidden_shared) or v_me = any (hidden_with);

  -- Everything I own: my appointments (also any appointment with one of my patients), my
  -- patients, then my calendar (its open slots, links, roles and members go with it).
  delete from public.appointments
  where owner_user_id = v_me
     or patient_id in (select id from public.patients where owner_user_id = v_me);
  delete from public.patients where owner_user_id = v_me;
  delete from public.workspaces where owner_user_id = v_me;

  -- Failed-login records of my email (they hold only its hash; they expire anyway).
  if v_email <> '' then
    delete from private.auth_attempts where email_hash = private.email_hash(v_email);
  end if;
end $$;

-- -----------------------------------------------------------------------------
-- 4. Download My Data
-- -----------------------------------------------------------------------------
create function public.my_data_export() returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
declare
  v_me uuid := auth.uid();
begin
  if not private.session_ok() then
    raise exception 'not logged in' using errcode = 'insufficient_privilege';
  end if;

  return jsonb_build_object(
    'account', (
      select jsonb_build_object(
        'email', auth.jwt() ->> 'email',
        'firstName', p.first_name,
        'lastName', p.last_name,
        'createdAt', p.created_at)
      from public.profiles p where p.user_id = v_me),
    'consents', coalesce((
      select jsonb_agg(jsonb_build_object('version', c.version, 'acceptedAt', c.accepted_at) order by c.accepted_at)
      from public.legal_consents c where c.user_id = v_me), '[]'::jsonb),
    'partners', coalesce((
      select jsonb_agg(jsonb_build_object('firstName', pr.first_name, 'lastName', pr.last_name, 'since', l.created_at)
                       order by l.created_at)
      from public.partner_links l
      join public.profiles pr on pr.user_id = case when l.user_a = v_me then l.user_b else l.user_a end
      where v_me in (l.user_a, l.user_b)), '[]'::jsonb),
    'appointments', coalesce((
      select jsonb_agg(jsonb_build_object(
        'start', a.starts_at, 'end', a.ends_at, 'status', a.status, 'kind', a.kind,
        'procedure', a.title, 'patientCode', pt.code,
        'myRole', r.key, 'mine', a.owner_user_id = v_me,
        'with', (
          select coalesce(jsonb_agg(coalesce(nullif(btrim(op.first_name || ' ' || op.last_name), ''), 'A former partner')), '[]'::jsonb)
          from public.appointment_participants o
          left join public.profiles op on op.user_id = o.user_id
          where o.appointment_id = a.id and o.user_id is distinct from v_me),
        'bookedAt', a.created_at) order by a.starts_at)
      from public.appointment_participants me
      join public.appointments a on a.id = me.appointment_id
      join public.workspace_roles r on r.id = me.role_id
      left join public.patients pt on pt.id = a.patient_id
      where me.user_id = v_me), '[]'::jsonb),
    'patients', coalesce((
      select jsonb_agg(jsonb_build_object('code', p.code, 'addedAt', p.created_at) order by p.created_at)
      from public.patients p where p.owner_user_id = v_me), '[]'::jsonb),
    'openSlots', coalesce((
      select jsonb_agg(jsonb_build_object(
        'start', lower(v.during), 'end', upper(v.during),
        'visibleTo', case when v.visible_to is null then null else (
          select coalesce(jsonb_agg(btrim(pr.first_name || ' ' || pr.last_name)), '[]'::jsonb)
          from public.profiles pr where pr.user_id = any (v.visible_to)) end) order by lower(v.during))
      from public.availability v where v.user_id = v_me), '[]'::jsonb),
    'weekTemplates', coalesce((
      select jsonb_agg(jsonb_build_object(
        'name', t.name, 'createdAt', t.created_at,
        'rows', (
          select coalesce(jsonb_agg(jsonb_build_object('weekday', w.weekday, 'from', w.start_time, 'to', w.end_time)
                                    order by w.weekday, w.start_time), '[]'::jsonb)
          from public.week_template_rows w where w.template_id = t.id)) order by t.created_at)
      from public.week_templates t where t.user_id = v_me), '[]'::jsonb),
    'courses', coalesce((
      select jsonb_agg(jsonb_build_object(
        'name', c.name, 'archived', c.archived, 'createdAt', c.created_at,
        'requirements', (
          select coalesce(jsonb_agg(jsonb_build_object(
            'procedure', q.procedure, 'required', q.required_count, 'countsAs', q.counts_as,
            'logged', (
              select coalesce(jsonb_agg(jsonb_build_object('on', e.performed_on, 'role', e.role, 'loggedAt', e.created_at)
                                        order by e.performed_on), '[]'::jsonb)
              from public.log_entries e where e.requirement_id = q.id and e.user_id = v_me)) order by q.created_at), '[]'::jsonb)
          from public.requirements q where q.course_id = c.id and q.user_id = v_me)) order by c.created_at)
      from public.courses c where c.user_id = v_me), '[]'::jsonb),
    'bookingLinks', coalesce((
      select jsonb_agg(jsonb_build_object(
        'procedure', b.title, 'lengthMin', b.duration_min, 'from', b.date_from, 'to', b.date_to,
        'address', b.address, 'note', b.note, 'status', b.status, 'createdAt', b.created_at,
        'patientCode', pt.code) order by b.created_at)
      from public.booking_links b
      left join public.patients pt on pt.id = b.patient_id
      where b.owner_user_id = v_me), '[]'::jsonb),
    'savedAddresses', coalesce((
      select jsonb_agg(jsonb_build_object('address', s.address, 'lastUsedAt', s.last_used_at) order by s.last_used_at desc)
      from public.booking_addresses s where s.user_id = v_me), '[]'::jsonb),
    'bookingRequests', coalesce((
      select jsonb_agg(jsonb_build_object(
        'procedure', h.title, 'start', h.starts_at, 'end', h.ends_at, 'outcome', h.outcome,
        'decidedAt', h.decided_at, 'requestedAt', h.created_at, 'patientCode', pt.code) order by h.created_at)
      from public.booking_request_history h
      left join public.patients pt on pt.id = h.patient_id
      where h.owner_user_id = v_me), '[]'::jsonb),
    'notifications', coalesce((
      select jsonb_agg(jsonb_build_object('addedAt', d.created_at, 'lastSeenAt', d.last_seen_at) order by d.created_at)
      from public.push_subscriptions d where d.user_id = v_me), '[]'::jsonb)
  );
end $$;

-- -----------------------------------------------------------------------------
-- 5. Who may call what
-- -----------------------------------------------------------------------------
revoke execute on function private.save_signup_consent() from public, anon, authenticated;
revoke execute on function
  public.legal_accepted(), public.accept_legal(text), public.delete_my_account(), public.my_data_export()
from public, anon;
grant execute on function
  public.legal_accepted(), public.accept_legal(text), public.delete_my_account(), public.my_data_export()
to authenticated;
