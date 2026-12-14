-- =============================================================================
-- Studental migration 16 (M2-B, user's design 2026-12-14): one calendar per person,
-- partners are LINKS.
--
--   * Everyone has ONE calendar of their own (their workspace, as at sign-up). Nobody shares
--     a calendar any more: a workspace has exactly one active member.
--   * partner_links: two people who are partners. A person can have none, one or several
--     (setting partners.max). Inviting and joining (migration 14's one-time link) now only
--     makes a link: nothing moves, and joining is never refused for upcoming appointments.
--   * A joint appointment lives in its MAIN's calendar; the assistant reads it because
--     they are in it (migration 14's policies).
--   * Open slots: each has "visible to" (null = all my partners, or a list of them; an empty
--     list = only me). Nobody reads a partner's slots directly any more: the server hands out
--     the times we are BOTH open (shared_open_slots) and, for the "Open slots" screen, the
--     partner's slots they show me (partner_open_slots), minus the partner's appointments,
--     never what those are.
--   * Booking with a partner: they must be my partner, and their slot must be visible to me.
--   * Removing a partner cuts only that link. Upcoming joint appointments stay with their
--     main, without the other; past ones stay in everyone's history.
--   * calendar_show: what my "Show" panel hides, saved to my account (same on every device).
--   * Current shared calendars are split: the owner keeps it, the other gets their own back
--     with their open slots, patients and the appointments where they are the main; the two
--     become partners.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 1. Partner links
-- -----------------------------------------------------------------------------
create table public.partner_links (
  user_a     uuid not null references auth.users (id) on delete cascade,
  user_b     uuid not null references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_a, user_b),
  check (user_a < user_b)   -- one row per pair, whatever the order
);
create index partner_links_b on public.partner_links (user_b);

alter table public.partner_links enable row level security;
revoke all on public.partner_links from anon, authenticated;
grant select on public.partner_links to authenticated;
create policy partner_links_mine on public.partner_links for select to authenticated
  using (private.session_ok() and auth.uid() in (user_a, user_b));

-- True if the current user and p_other are partners.
create function private.are_partners(p_other uuid) returns boolean
language sql stable security definer set search_path = ''
as $$
  select private.session_ok() and exists (
    select 1 from public.partner_links
    where user_a = least(auth.uid(), p_other) and user_b = greatest(auth.uid(), p_other)
  )
$$;

-- A person's partners.
create function private.partners_of(p_user uuid) returns setof uuid
language sql stable security definer set search_path = ''
as $$
  select case when user_a = p_user then user_b else user_a end
  from public.partner_links where p_user in (user_a, user_b)
$$;

create function private.partner_count(p_user uuid) returns integer
language sql stable security definer set search_path = ''
as $$ select count(*)::integer from public.partner_links where p_user in (user_a, user_b) $$;

-- A person's own calendar.
create function private.workspace_of(p_user uuid) returns uuid
language sql stable security definer set search_path = ''
as $$
  select workspace_id from public.workspace_members where user_id = p_user and status = 'active' limit 1
$$;

-- -----------------------------------------------------------------------------
-- 2. One person per calendar (replaces the members.max limit of migration 1).
-- -----------------------------------------------------------------------------
create or replace function private.enforce_member_limit() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if new.status <> 'active' or (tg_op = 'UPDATE' and old.status = 'active') then
    return new;
  end if;
  perform 1 from public.workspaces where id = new.workspace_id for update;
  if exists (
    select 1 from public.workspace_members
    where workspace_id = new.workspace_id and status = 'active' and user_id <> new.user_id
  ) then
    raise exception 'a calendar belongs to one person' using errcode = 'check_violation';
  end if;
  return new;
end $$;

-- -----------------------------------------------------------------------------
-- 3. Split today's shared calendars into one each, and link the two as partners.
-- -----------------------------------------------------------------------------
do $$
declare
  w      record;
  m      record;
  v_keep uuid;
  v_new  uuid;
  v_name text;
begin
  for w in
    select ws.id, ws.owner_user_id from public.workspaces ws
    where (select count(*) from public.workspace_members
           where workspace_id = ws.id and status = 'active') > 1
  loop
    -- The owner keeps the calendar (or the earliest member, if the owner left).
    select user_id into v_keep from public.workspace_members
    where workspace_id = w.id and status = 'active'
    order by (user_id = w.owner_user_id) desc, joined_at
    limit 1;

    for m in
      select user_id from public.workspace_members
      where workspace_id = w.id and status = 'active' and user_id <> v_keep
    loop
      select first_name into v_name from public.profiles where user_id = m.user_id;
      insert into public.workspaces (name, owner_user_id)
      values (coalesce(v_name, 'Student'), m.user_id)
      returning id into v_new;
      insert into public.workspace_roles (workspace_id, key, label, counts_as) values
        (v_new, 'main', 'Main', 'main'),
        (v_new, 'assistant', 'Assistant', 'assistant');

      -- Their open slots, their patients and the appointments where they are the main.
      update public.availability set workspace_id = v_new where user_id = m.user_id;
      update public.patients set workspace_id = v_new where workspace_id = w.id and owner_user_id = m.user_id;
      update public.appointments set workspace_id = v_new where workspace_id = w.id and owner_user_id = m.user_id;
      update public.appointment_participants p
      set workspace_id = v_new,
          role_id = (select r_new.id from public.workspace_roles r_new
                     join public.workspace_roles r_old on r_old.key = r_new.key
                     where r_old.id = p.role_id and r_new.workspace_id = v_new)
      where p.appointment_id in (select id from public.appointments where workspace_id = v_new);

      update public.workspace_members set status = 'removed' where workspace_id = w.id and user_id = m.user_id;
      insert into public.workspace_members (workspace_id, user_id, status) values (v_new, m.user_id, 'active');

      insert into public.partner_links (user_a, user_b)
      values (least(v_keep, m.user_id), greatest(v_keep, m.user_id))
      on conflict do nothing;
    end loop;
  end loop;
end $$;

-- -----------------------------------------------------------------------------
-- 4. Open slots: who sees them.
--    visible_to: null = all my partners (also ones added later); a list = only them;
--    an empty list = only me. Kept sorted and without repeats, so equal choices compare equal.
-- -----------------------------------------------------------------------------
alter table public.availability add column visible_to uuid[];

-- Sorted, no repeats, every one my partner. Null stays null.
create function private.clean_visible_to(p_visible_to uuid[]) returns uuid[]
language plpgsql stable security definer set search_path = ''
as $$
declare v uuid[];
begin
  if p_visible_to is null then
    return null;
  end if;
  select coalesce(array_agg(distinct x order by x), '{}') into v from unnest(p_visible_to) x where x is not null;
  if exists (select 1 from unnest(v) x where not private.are_partners(x)) then
    raise exception 'you can only show open slots to your partners' using errcode = 'invalid_parameter_value';
  end if;
  return v;
end $$;

-- Add an open slot, visible to p_visible_to. Over an existing slot it replaces that part
-- (so this also changes who sees a slot); it joins neighbours that have the same choice.
drop function public.add_availability(timestamptz, timestamptz);
create function public.add_availability(p_start timestamptz, p_end timestamptz, p_visible_to uuid[] default null)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_ws  uuid := private.require_member();
  v_vis uuid[] := private.clean_visible_to(p_visible_to);
  v_new tstzrange;
  v_merged tstzrange;
  r     record;
begin
  perform private.assert_valid_range(p_start, p_end);
  v_new := tstzrange(p_start, p_end, '[)');

  -- Cut the new time out of my slots (each remainder keeps its own choice).
  for r in
    select id, during, visible_to from public.availability
    where user_id = auth.uid() and during && v_new
    for update
  loop
    delete from public.availability where id = r.id;
    if lower(r.during) < lower(v_new) then
      insert into public.availability (workspace_id, user_id, during, visible_to)
      values (v_ws, auth.uid(), tstzrange(lower(r.during), lower(v_new), '[)'), r.visible_to);
    end if;
    if upper(r.during) > upper(v_new) then
      insert into public.availability (workspace_id, user_id, during, visible_to)
      values (v_ws, auth.uid(), tstzrange(upper(v_new), upper(r.during), '[)'), r.visible_to);
    end if;
  end loop;

  -- Join touching slots with the same choice.
  select tstzrange(least(min(lower(during)), lower(v_new)), greatest(max(upper(during)), upper(v_new)), '[)')
  into v_merged
  from public.availability
  where user_id = auth.uid() and during -|- v_new and visible_to is not distinct from v_vis;

  delete from public.availability
  where user_id = auth.uid() and during -|- v_new and visible_to is not distinct from v_vis;

  insert into public.availability (workspace_id, user_id, during, visible_to)
  values (v_ws, auth.uid(), coalesce(v_merged, v_new), v_vis);
end $$;

-- Remove open time (as in migration 3); what's left of a slot keeps its choice.
create or replace function public.remove_availability(p_start timestamptz, p_end timestamptz) returns void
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
    select id, during, visible_to from public.availability
    where user_id = auth.uid() and during && v_cut
    for update
  loop
    delete from public.availability where id = r.id;
    if lower(r.during) < lower(v_cut) then
      insert into public.availability (workspace_id, user_id, during, visible_to)
      values (v_ws, auth.uid(), tstzrange(lower(r.during), lower(v_cut), '[)'), r.visible_to);
    end if;
    if upper(r.during) > upper(v_cut) then
      insert into public.availability (workspace_id, user_id, during, visible_to)
      values (v_ws, auth.uid(), tstzrange(upper(v_cut), upper(r.during), '[)'), r.visible_to);
    end if;
  end loop;
end $$;

-- My open slots only. A partner's come through shared_open_slots / partner_is_open.
drop policy availability_select on public.availability;
create policy availability_select on public.availability for select to authenticated
  using (private.session_ok() and user_id = auth.uid());

-- p_user's open time that p_viewer may see (all of it when they are the same person).
create function private.open_time_for(p_user uuid, p_viewer uuid, p_window tstzrange) returns tstzmultirange
language sql stable security definer set search_path = ''
as $$
  select coalesce(range_agg(a.during * p_window), '{}'::tstzmultirange)
  from public.availability a
  where a.user_id = p_user and a.during && p_window
    and (p_user = p_viewer or a.visible_to is null or p_viewer = any (a.visible_to))
$$;

-- p_user's active appointments in a window, as busy time (no details).
create function private.busy_time(p_user uuid, p_window tstzrange) returns tstzmultirange
language sql stable security definer set search_path = ''
as $$
  select coalesce(range_agg(p.during * p_window), '{}'::tstzmultirange)
  from public.appointment_participants p
  where p.user_id = p_user and p.is_active and p.during && p_window
$$;

-- Times I and each partner are BOTH open (each slot visible to the other: a slot I keep
-- from Lexie isn't "both open" with Lexie on my screen either), minus the partner's
-- appointments. Nothing else about the partner's calendar leaves the database.
create function public.shared_open_slots(p_from timestamptz, p_to timestamptz)
returns table (partner_id uuid, starts_at timestamptz, ends_at timestamptz)
language sql stable security definer set search_path = ''
as $$
  with win as (select tstzrange(p_from, p_to, '[)') as w where private.session_ok() and p_from < p_to)
  select pid, lower(x), upper(x)
  from win
  cross join lateral private.partners_of(auth.uid()) pid
  cross join lateral unnest(
    (private.open_time_for(pid, auth.uid(), win.w) * private.open_time_for(auth.uid(), pid, win.w))
    - private.busy_time(pid, win.w)
  ) x
  order by 2, 1
$$;

-- Each partner's open slots that they show me, minus their appointments. Only for the
-- "Open slots" screen, where I can match a partner's slot ("I'm open then too") and for
-- "Book with <partner>" (mark me open and book). The everyday calendar shows only shared time.
create function public.partner_open_slots(p_from timestamptz, p_to timestamptz)
returns table (partner_id uuid, starts_at timestamptz, ends_at timestamptz)
language sql stable security definer set search_path = ''
as $$
  with win as (select tstzrange(p_from, p_to, '[)') as w where private.session_ok() and p_from < p_to)
  select pid, lower(x), upper(x)
  from win
  cross join lateral private.partners_of(auth.uid()) pid
  cross join lateral unnest(private.open_time_for(pid, auth.uid(), win.w) - private.busy_time(pid, win.w)) x
  order by 2, 1
$$;

-- Is my partner open (to me) for this whole time? For the booking screen's check.
create function public.partner_is_open(p_partner uuid, p_start timestamptz, p_end timestamptz) returns boolean
language sql stable security definer set search_path = ''
as $$
  select private.are_partners(p_partner) and p_start < p_end
     and private.open_time_for(p_partner, auth.uid(), tstzrange(p_start, p_end, '[)'))
         @> tstzrange(p_start, p_end, '[)')
$$;

-- Am I open for this whole time, in slots my partner may see? (Null partner: any of my slots.)
create function public.me_open_for(p_partner uuid, p_start timestamptz, p_end timestamptz) returns boolean
language sql stable security definer set search_path = ''
as $$
  select private.session_ok() and p_start < p_end
     and private.open_time_for(auth.uid(), coalesce(p_partner, auth.uid()), tstzrange(p_start, p_end, '[)'))
         @> tstzrange(p_start, p_end, '[)')
$$;

-- -----------------------------------------------------------------------------
-- 5. Booking rules: everyone in it must be open, in slots visible to the other person.
-- -----------------------------------------------------------------------------
create or replace function private.assert_appointment_allowed(p_appointment_id uuid, p_free_time_needed boolean)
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
      and not (private.open_time_for(
        p.user_id,
        -- the other person in it (or themselves, when alone)
        coalesce((select o.user_id from public.appointment_participants o
                  where o.appointment_id = p.appointment_id and o.is_active and o.user_id <> p.user_id
                  limit 1), p.user_id),
        p.during) @> p.during);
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

-- Create an appointment.
--   p_partner: who else is in it (one of my partners), or null.
--   As main: the patient is mine and it lives in my calendar; p_partner assists (optional).
--   As assistant: p_partner is required and is the main; the patient is theirs and the
--   appointment lives in their calendar.
--   p_patient_id null = a new patient code for the main.
drop function public.create_appointment(text, timestamptz, timestamptz, text, uuid, boolean, text, boolean);
create function public.create_appointment(
  p_kind text, p_start timestamptz, p_end timestamptz,
  p_my_role text default 'main', p_patient_id uuid default null, p_partner uuid default null,
  p_title text default null, p_private boolean default false
) returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  v_my_ws   uuid := private.require_member();
  v_me      uuid := auth.uid();
  v_ws      uuid;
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
  if p_partner is not null and not private.are_partners(p_partner) then
    raise exception 'that person is not your partner' using errcode = 'insufficient_privilege';
  end if;
  if p_private and (p_my_role <> 'main' or p_partner is not null) then
    raise exception 'a private booking is only me, as main' using errcode = 'invalid_parameter_value';
  end if;

  if p_kind = 'personal' then
    insert into public.appointments (workspace_id, kind, owner_user_id, starts_at, ends_at, created_by, title)
    values (v_my_ws, 'personal', v_me, p_start, p_end, v_me, v_title)
    returning id into v_id;
    insert into public.appointment_participants (appointment_id, workspace_id, user_id, role_id, during)
    values (v_id, v_my_ws, v_me, private.role_id(v_my_ws, 'main'), tstzrange(p_start, p_end, '[)'));
    return v_id;
  end if;

  if p_my_role = 'main' then
    v_main := v_me;
    v_asst := p_partner;
    v_ws := v_my_ws;
  else
    if p_partner is null then
      raise exception 'you need a partner to be the assistant' using errcode = 'invalid_parameter_value';
    end if;
    v_main := p_partner;
    v_asst := v_me;
    v_ws := private.workspace_of(p_partner);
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
-- 6. Invite, join, remove (replaces migration 14's join/leave; the link itself is unchanged).
-- -----------------------------------------------------------------------------
drop function public.leave_partner();
drop function public.remove_partner();
drop function public.upcoming_with_partner();
drop function private.split_partnership(uuid);

create or replace function public.create_partner_invite() returns text
language plpgsql security definer set search_path = ''
as $$
declare
  v_ws    uuid := private.require_member();
  v_token text;
begin
  if private.partner_count(auth.uid()) >= private.setting_int('partners.max') then
    raise exception 'you have the most partners allowed' using errcode = 'check_violation';
  end if;
  delete from public.workspace_invites where created_by = auth.uid() and used_at is null;
  -- 128 random bits, URL-safe.
  v_token := rtrim(translate(encode(extensions.gen_random_bytes(16), 'base64'), '+/', '-_'), '=');
  insert into public.workspace_invites (workspace_id, created_by, token_hash, expires_at)
  values (v_ws, auth.uid(), private.invite_hash(v_token),
          now() + make_interval(mins => private.setting_int('invite.expiryMin')));
  perform private.write_audit('create', 'invite', null, v_ws);
  return v_token;
end $$;

create or replace function public.my_open_invite_expires_at() returns timestamptz
language sql stable security definer set search_path = ''
as $$
  select max(expires_at) from public.workspace_invites
  where created_by = auth.uid() and used_at is null and expires_at > now() and private.session_ok()
$$;

-- What a link leads to, before joining.
--   status: ok | invalid | used | expired | own (my own link) | already (we are partners)
--         | has_partner (I have the most partners allowed) | full (the inviter has)
create or replace function public.partner_invite_info(p_token text)
returns table (status text, inviter_name text)
language plpgsql stable security definer set search_path = ''
as $$
declare
  v_inv  public.workspace_invites;
  v_name text;
  v_max  integer := private.setting_int('partners.max');
begin
  perform private.require_member();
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
      when v_inv.created_by = auth.uid() then 'own'
      when private.are_partners(v_inv.created_by) then 'already'
      when private.partner_count(auth.uid()) >= v_max then 'has_partner'
      when private.partner_count(v_inv.created_by) >= v_max then 'full'
      else 'ok'
    end,
    v_name;
end $$;

-- Become partners with the person who sent the link. Nothing moves.
create or replace function public.join_partner(p_token text) returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_me  uuid := auth.uid();
  v_ws  uuid := private.require_member();
  v_inv public.workspace_invites;
  v_max integer := private.setting_int('partners.max');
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
  if v_inv.created_by = v_me then
    raise exception 'this is your own invite link' using errcode = 'invalid_parameter_value';
  end if;
  if private.are_partners(v_inv.created_by) then
    raise exception 'you are already partners' using errcode = 'unique_violation';
  end if;
  -- Both people's link counts are locked in a fixed order, so two joins can't pass the limit together.
  perform 1 from public.profiles where user_id in (v_me, v_inv.created_by) order by user_id for update;
  if private.partner_count(v_me) >= v_max then
    raise exception 'you have the most partners allowed' using errcode = 'check_violation';
  end if;
  if private.partner_count(v_inv.created_by) >= v_max then
    raise exception 'they have the most partners allowed (partner limit)' using errcode = 'check_violation';
  end if;

  insert into public.partner_links (user_a, user_b)
  values (least(v_me, v_inv.created_by), greatest(v_me, v_inv.created_by));
  update public.workspace_invites set used_by = v_me, used_at = now() where id = v_inv.id;
  perform private.write_audit('join', 'partner', v_inv.created_by::text, v_ws);
end $$;

-- My partners, oldest link first.
create function public.my_partners()
returns table (user_id uuid, first_name text, last_name text, since timestamptz)
language sql stable security definer set search_path = ''
as $$
  select pr.user_id, pr.first_name, pr.last_name, l.created_at
  from public.partner_links l
  join public.profiles pr on pr.user_id = case when l.user_a = auth.uid() then l.user_b else l.user_a end
  where private.session_ok() and auth.uid() in (l.user_a, l.user_b)
  order by l.created_at, pr.first_name
$$;

-- For the warning before removing: upcoming appointments this partner and I share.
create function public.upcoming_with_partner(p_partner uuid) returns integer
language sql stable security definer set search_path = ''
as $$
  select count(*)::integer
  from public.appointments a
  join public.appointment_participants me on me.appointment_id = a.id and me.user_id = auth.uid()
  join public.appointment_participants them on them.appointment_id = a.id and them.user_id = p_partner
  where private.session_ok() and a.status = 'scheduled' and a.starts_at > now()
$$;

-- Stop being partners. Upcoming joint appointments stay with their main, without the other;
-- past ones stay as they are. Each stops showing open slots to the other.
create function public.remove_partner(p_partner uuid) returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_ws uuid := private.require_member();
  v_me uuid := auth.uid();
  r    record;
begin
  if p_partner is null or not private.are_partners(p_partner) then
    raise exception 'that person is not your partner' using errcode = 'check_violation';
  end if;

  for r in
    select a.id, a.owner_user_id from public.appointments a
    join public.appointment_participants me on me.appointment_id = a.id and me.user_id = v_me
    join public.appointment_participants them on them.appointment_id = a.id and them.user_id = p_partner
    where a.status = 'scheduled' and a.starts_at > now()
  loop
    delete from public.appointment_courses where appointment_id = r.id and user_id <> r.owner_user_id;
    delete from public.appointment_participants where appointment_id = r.id and user_id <> r.owner_user_id;
  end loop;

  update public.availability set visible_to = array_remove(visible_to, p_partner)
  where user_id = v_me and p_partner = any (visible_to);
  update public.availability set visible_to = array_remove(visible_to, v_me)
  where user_id = p_partner and v_me = any (visible_to);

  delete from public.partner_links where user_a = least(v_me, p_partner) and user_b = greatest(v_me, p_partner);
  perform private.write_audit('leave', 'partner', p_partner::text, v_ws);
end $$;

-- -----------------------------------------------------------------------------
-- 7. Partners can read each other's names.
-- -----------------------------------------------------------------------------
drop policy profiles_select on public.profiles;
create policy profiles_select on public.profiles for select to authenticated
  using (private.shares_workspace_with(user_id) or private.shares_appointment_with(user_id)
         or private.are_partners(user_id));

-- -----------------------------------------------------------------------------
-- 8. The "Show" panel, saved to my account. Lists hold what is UNticked, so a new
--    partner shows up ticked. Written only through set_calendar_show (partners only).
-- -----------------------------------------------------------------------------
create table public.calendar_show (
  user_id        uuid primary key references auth.users (id) on delete cascade,
  hidden_shared  uuid[] not null default '{}',   -- partners whose "Both open" is unticked
  show_just_mine boolean not null default false, -- "Just Mine" open slots
  hidden_with    uuid[] not null default '{}',   -- partners whose appointments are unticked
  hide_solo      boolean not null default false, -- "Without a Partner" unticked
  updated_at     timestamptz not null default now()
);
alter table public.calendar_show enable row level security;
revoke all on public.calendar_show from anon, authenticated;
grant select on public.calendar_show to authenticated;
create policy calendar_show_mine on public.calendar_show for select to authenticated
  using (private.session_ok() and user_id = auth.uid());

create function public.set_calendar_show(
  p_hidden_shared uuid[], p_show_just_mine boolean, p_hidden_with uuid[], p_hide_solo boolean
) returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_shared uuid[];
  v_with   uuid[];
begin
  perform private.require_member();
  select coalesce(array_agg(distinct x order by x), '{}') into v_shared
  from unnest(coalesce(p_hidden_shared, '{}')) x where private.are_partners(x);
  select coalesce(array_agg(distinct x order by x), '{}') into v_with
  from unnest(coalesce(p_hidden_with, '{}')) x where private.are_partners(x);
  insert into public.calendar_show (user_id, hidden_shared, show_just_mine, hidden_with, hide_solo, updated_at)
  values (auth.uid(), v_shared, coalesce(p_show_just_mine, false), v_with, coalesce(p_hide_solo, false), now())
  on conflict (user_id) do update set
    hidden_shared = excluded.hidden_shared, show_just_mine = excluded.show_just_mine,
    hidden_with = excluded.hidden_with, hide_solo = excluded.hide_solo, updated_at = excluded.updated_at;
end $$;

-- -----------------------------------------------------------------------------
-- 9. Settings no longer used, and grants.
-- -----------------------------------------------------------------------------
delete from private.app_settings where key in ('members.min', 'members.max');

revoke execute on all functions in schema private from public, anon;
grant execute on function private.are_partners(uuid) to authenticated;

revoke execute on function
  public.add_availability(timestamptz, timestamptz, uuid[]),
  public.shared_open_slots(timestamptz, timestamptz),
  public.partner_open_slots(timestamptz, timestamptz),
  public.partner_is_open(uuid, timestamptz, timestamptz),
  public.me_open_for(uuid, timestamptz, timestamptz),
  public.create_appointment(text, timestamptz, timestamptz, text, uuid, uuid, text, boolean),
  public.my_partners(),
  public.upcoming_with_partner(uuid),
  public.remove_partner(uuid),
  public.set_calendar_show(uuid[], boolean, uuid[], boolean)
from public, anon;
grant execute on function
  public.add_availability(timestamptz, timestamptz, uuid[]),
  public.shared_open_slots(timestamptz, timestamptz),
  public.partner_open_slots(timestamptz, timestamptz),
  public.partner_is_open(uuid, timestamptz, timestamptz),
  public.me_open_for(uuid, timestamptz, timestamptz),
  public.create_appointment(text, timestamptz, timestamptz, text, uuid, uuid, text, boolean),
  public.my_partners(),
  public.upcoming_with_partner(uuid),
  public.remove_partner(uuid),
  public.set_calendar_show(uuid[], boolean, uuid[], boolean)
to authenticated;
