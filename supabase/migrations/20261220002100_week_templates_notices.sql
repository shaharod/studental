-- =============================================================================
-- Studental migration 21 (M2-D, the pilot client's request + user's design 2026-12-20):
-- week templates and shared-slot notices.
--
--   * Week templates: personal, named weeks of rows (weekday · from–to · visible to).
--     Applying one fills every week of a date range with ordinary open slots (past, booked
--     and already-open times skipped; nothing removed). Changing or deleting a template
--     never touches slots already filled in.
--   * Shared-slot notices: every change to open slots a partner can see makes ONE notice per
--     partner per action (never one per slot), both ways. A change compares what each partner
--     could see of my slots before and after it; calls that belong to one user action carry
--     the same action id and are merged into one notice (net effect: opened then removed in
--     the same action = nothing). Slots only I can see notify nobody; past times notify nobody.
--   * Answers: Open the Same (open the same still-future times for me, visible to the partner;
--     booked times skipped; the partner is told it was APPROVED, not "opened"), Remove Mine Too / Stop Showing It (for removed times: my matching
--     slots visible only to that partner are removed, ones also visible to others stop showing
--     to that partner; only the same hours), OK / Not Now. Answered notices are kept
--     schedule.noticeKeepDays days, then removed on the next read (no cron).
--   * The old add_availability / remove_availability keep their behavior; their work moved
--     into private.add_slot / private.remove_slot so other functions reuse it.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 1. The slot work itself, without notices (unchanged behavior from migration 16).
-- -----------------------------------------------------------------------------

-- Add an open slot for me, visible to p_vis (already cleaned). Over an existing slot it
-- replaces that part; it joins neighbours that have the same choice.
create function private.add_slot(p_start timestamptz, p_end timestamptz, p_vis uuid[]) returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_ws  uuid := private.require_member();
  v_new tstzrange;
  v_merged tstzrange;
  r     record;
begin
  perform private.assert_valid_range(p_start, p_end);
  v_new := tstzrange(p_start, p_end, '[)');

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

  select tstzrange(least(min(lower(during)), lower(v_new)), greatest(max(upper(during)), upper(v_new)), '[)')
  into v_merged
  from public.availability
  where user_id = auth.uid() and during -|- v_new and visible_to is not distinct from p_vis;

  delete from public.availability
  where user_id = auth.uid() and during -|- v_new and visible_to is not distinct from p_vis;

  insert into public.availability (workspace_id, user_id, during, visible_to)
  values (v_ws, auth.uid(), coalesce(v_merged, v_new), p_vis);
end $$;

-- Remove my open time; what's left of a slot keeps its choice. Refused over a patient appointment.
create function private.remove_slot(p_start timestamptz, p_end timestamptz) returns void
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

-- A visible-to list kept to my current partners (a partner removed since drops out). Null stays null.
create function private.keep_partners(p_vis uuid[]) returns uuid[]
language sql stable security definer set search_path = ''
as $$
  select case when p_vis is null then null else
    coalesce((select array_agg(distinct x order by x) from unnest(p_vis) x
              where x in (select private.partners_of(auth.uid()))), '{}') end
$$;

-- -----------------------------------------------------------------------------
-- 2. Shared-slot notices
-- -----------------------------------------------------------------------------
create table public.schedule_notices (
  id           uuid primary key default gen_random_uuid(),
  recipient_id uuid not null references auth.users (id) on delete cascade,
  actor_id     uuid not null references auth.users (id) on delete cascade,
  -- One user action (all its calls carry this id). Unique per actor and recipient: someone
  -- else's id can never merge into another person's notice.
  action_id    uuid not null,
  -- 'change' = the partner changed their shared slots; 'approved' = the partner tapped Open the
  -- Same on my notice (user, 2026-12-21: says "approved", only OK).
  kind         text not null default 'change' check (kind in ('change', 'approved')),
  opened       tstzmultirange not null default '{}',
  removed      tstzmultirange not null default '{}',
  created_at   timestamptz not null default now(),
  seen_at      timestamptz,
  outcome      text check (outcome in ('opened_same', 'removed_mine', 'stopped_showing', 'ok', 'not_now')),
  answered_at  timestamptz,
  unique (action_id, actor_id, recipient_id)
);
create index schedule_notices_recipient on public.schedule_notices (recipient_id, created_at desc);

alter table public.schedule_notices enable row level security;
revoke all on public.schedule_notices from anon, authenticated;
grant select on public.schedule_notices to authenticated;
create policy schedule_notices_mine on public.schedule_notices for select to authenticated
  using (private.session_ok() and recipient_id = auth.uid());

-- What each of my partners can see of my open time in a window, before a change.
create function private.partner_views(p_w tstzrange, out pids uuid[], out views tstzmultirange[])
language sql stable security definer set search_path = ''
as $$
  select coalesce(array_agg(pid order by pid), '{}'),
         coalesce(array_agg(private.open_time_for(auth.uid(), pid, p_w) order by pid), '{}')
  from private.partners_of(auth.uid()) pid
$$;

-- After a change: compare with the views from before and merge the difference (future only)
-- into ONE notice per partner for this action.
create function private.note_changes(p_action uuid, p_w tstzrange, p_pids uuid[], p_before tstzmultirange[])
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_future tstzmultirange := tstzmultirange(tstzrange(now(), null));
  v_after  tstzmultirange;
  v_add    tstzmultirange;
  v_rem    tstzmultirange;
begin
  for i in 1 .. coalesce(array_length(p_pids, 1), 0) loop
    v_after := private.open_time_for(auth.uid(), p_pids[i], p_w);
    v_add := (v_after - p_before[i]) * v_future;
    v_rem := (p_before[i] - v_after) * v_future;
    continue when isempty(v_add) and isempty(v_rem);
    insert into public.schedule_notices as n (recipient_id, actor_id, action_id, opened, removed)
    values (p_pids[i], auth.uid(), p_action, v_add, v_rem)
    on conflict (action_id, actor_id, recipient_id) do update
      -- Net effect within one action: removing what this action opened cancels it, and so on.
      set opened  = (n.opened - excluded.removed) + (excluded.opened - n.removed),
          removed = (n.removed - excluded.opened) + (excluded.removed - n.opened)
      where n.outcome is null;
  end loop;
  delete from public.schedule_notices
  where action_id = p_action and actor_id = auth.uid() and outcome is null
    and isempty(opened) and isempty(removed);
end $$;

-- What Open the Same would open for me now: the notice's opened times that are still future,
-- still open by the partner (visible to me), minus my time already open to the partner and
-- my appointments.
create function private.open_same_target(p_actor uuid, p_opened tstzmultirange) returns tstzmultirange
language plpgsql stable security definer set search_path = ''
as $$
declare v_w tstzrange;
begin
  if isempty(p_opened) or not private.are_partners(p_actor) then
    return '{}';
  end if;
  v_w := tstzrange(greatest(lower(p_opened), now()), upper(p_opened), '[)');
  if isempty(v_w) then
    return '{}';
  end if;
  return (p_opened * tstzmultirange(v_w) * private.open_time_for(p_actor, auth.uid(), v_w))
         - private.open_time_for(auth.uid(), p_actor, v_w)
         - private.busy_time(auth.uid(), v_w);
end $$;

-- Does only p_actor see a slot with this choice? (A list of just them, or "all partners"
-- while they are my only partner.)
create function private.only_actor_sees(p_vis uuid[], p_actor uuid) returns boolean
language sql stable security definer set search_path = ''
as $$
  select case when p_vis is null
    then not exists (select 1 from private.partners_of(auth.uid()) x where x <> p_actor)
    else p_vis = array[p_actor] end
$$;

-- For a notice's removed times: "remove_mine" if some of my matching slots (still future,
-- visible to the partner) are seen only by them, "stop_showing" if they are also seen by
-- others, null if nothing of mine matches.
create function private.removal_choice(p_actor uuid, p_removed tstzmultirange) returns text
language plpgsql stable security definer set search_path = ''
as $$
declare
  v_w tstzrange;
  v_any boolean := false;
  r record;
begin
  if isempty(p_removed) or not private.are_partners(p_actor) then
    return null;
  end if;
  v_w := tstzrange(greatest(lower(p_removed), now()), upper(p_removed), '[)');
  if isempty(v_w) then
    return null;
  end if;
  for r in
    select a.visible_to from public.availability a
    where a.user_id = auth.uid() and a.during && v_w
      and (a.visible_to is null or p_actor = any (a.visible_to))
      and not isempty(tstzmultirange(a.during) * p_removed * tstzmultirange(v_w))
  loop
    if private.only_actor_sees(r.visible_to, p_actor) then
      return 'remove_mine';
    end if;
    v_any := true;
  end loop;
  return case when v_any then 'stop_showing' end;
end $$;

-- Spans of a multirange as JSON [{start, end}], sorted.
create function private.spans_json(p tstzmultirange) returns jsonb
language sql immutable set search_path = ''
as $$
  select coalesce(jsonb_agg(jsonb_build_object('start', lower(x), 'end', upper(x)) order by lower(x)), '[]')
  from unnest(p) x
$$;

-- -----------------------------------------------------------------------------
-- 3. Adding and removing slots now notify partners.
-- -----------------------------------------------------------------------------
drop function public.add_availability(timestamptz, timestamptz, uuid[]);
create function public.add_availability(
  p_start timestamptz, p_end timestamptz, p_visible_to uuid[] default null, p_action uuid default null
) returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_vis    uuid[] := private.clean_visible_to(p_visible_to);
  v_w      tstzrange;
  v_pids   uuid[];
  v_before tstzmultirange[];
begin
  perform private.require_member();
  perform private.assert_valid_range(p_start, p_end);
  v_w := tstzrange(p_start, p_end, '[)');
  select pids, views into v_pids, v_before from private.partner_views(v_w);
  perform private.add_slot(p_start, p_end, v_vis);
  perform private.note_changes(coalesce(p_action, gen_random_uuid()), v_w, v_pids, v_before);
end $$;

drop function public.remove_availability(timestamptz, timestamptz);
create function public.remove_availability(p_start timestamptz, p_end timestamptz, p_action uuid default null)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_w      tstzrange;
  v_pids   uuid[];
  v_before tstzmultirange[];
begin
  perform private.require_member();
  perform private.assert_valid_range(p_start, p_end);
  v_w := tstzrange(p_start, p_end, '[)');
  select pids, views into v_pids, v_before from private.partner_views(v_w);
  perform private.remove_slot(p_start, p_end);
  perform private.note_changes(coalesce(p_action, gen_random_uuid()), v_w, v_pids, v_before);
end $$;

-- -----------------------------------------------------------------------------
-- 4. Week templates
-- -----------------------------------------------------------------------------
create table public.week_templates (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null references auth.users (id) on delete cascade,
  name       text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index week_templates_user on public.week_templates (user_id);

create table public.week_template_rows (
  id          uuid primary key default gen_random_uuid(),
  template_id uuid not null references public.week_templates (id) on delete cascade,
  user_id     uuid not null references auth.users (id) on delete cascade,
  weekday     smallint not null check (weekday between 0 and 6),
  start_time  time not null,
  end_time    time not null,          -- '24:00' = midnight at the end of the day
  visible_to  uuid[],                 -- as on a slot: null = all my partners
  check (end_time > start_time)
);
create index week_template_rows_template on public.week_template_rows (template_id);

alter table public.week_templates enable row level security;
alter table public.week_template_rows enable row level security;
revoke all on public.week_templates, public.week_template_rows from anon, authenticated;
grant select on public.week_templates, public.week_template_rows to authenticated;
create policy week_templates_mine on public.week_templates for select to authenticated
  using (private.session_ok() and user_id = auth.uid());
create policy week_template_rows_mine on public.week_template_rows for select to authenticated
  using (private.session_ok() and user_id = auth.uid());

-- Minutes since midnight of a time ('24:00' = 1440).
create function private.time_min(p time) returns integer
language sql immutable set search_path = ''
as $$ select (extract(epoch from p) / 60)::integer $$;

-- Create (p_id null) or replace a template: its name and ALL its rows.
-- p_rows: [{weekday, from "HH:MM", to "HH:MM", visibleTo: null | [uuid]}].
create function public.save_week_template(p_id uuid, p_name text, p_rows jsonb) returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  v_me   uuid := auth.uid();
  v_name text := btrim(coalesce(p_name, ''));
  v_grid integer := private.setting_int('appointment.gridMin');
  v_id   uuid;
  v_day  integer;
  v_from time;
  v_to   time;
  v_vis  uuid[];
  r      jsonb;
begin
  perform private.require_member();
  if v_name = '' then
    raise exception 'template name is missing' using errcode = 'invalid_parameter_value';
  end if;
  if char_length(v_name) > private.setting_int('schedule.templateNameMaxLength') then
    raise exception 'template name is too long (at most %)', private.setting_int('schedule.templateNameMaxLength')
      using errcode = 'invalid_parameter_value';
  end if;
  if p_rows is null or jsonb_typeof(p_rows) <> 'array' or jsonb_array_length(p_rows) = 0 then
    raise exception 'a template needs at least one row' using errcode = 'invalid_parameter_value';
  end if;
  if jsonb_array_length(p_rows) > private.setting_int('schedule.maxTemplateRows') then
    raise exception 'too many template rows (at most %)', private.setting_int('schedule.maxTemplateRows')
      using errcode = 'invalid_parameter_value';
  end if;

  if p_id is null then
    if (select count(*) from public.week_templates where user_id = v_me) >= private.setting_int('schedule.maxTemplates') then
      raise exception 'too many templates (at most %)', private.setting_int('schedule.maxTemplates')
        using errcode = 'invalid_parameter_value';
    end if;
    insert into public.week_templates (user_id, name) values (v_me, v_name) returning id into v_id;
  else
    update public.week_templates set name = v_name, updated_at = now()
    where id = p_id and user_id = v_me returning id into v_id;
    if v_id is null then
      raise exception 'not your template' using errcode = 'insufficient_privilege';
    end if;
    delete from public.week_template_rows where template_id = v_id;
  end if;

  for r in select * from jsonb_array_elements(p_rows) loop
    begin
      v_day := (r ->> 'weekday')::integer;
      v_from := (r ->> 'from')::time;
      v_to := (r ->> 'to')::time;
    exception when others then
      raise exception 'template row is not valid' using errcode = 'invalid_parameter_value';
    end;
    if v_day is null or v_day not between 0 and 6 or v_from is null or v_to is null then
      raise exception 'template row is not valid' using errcode = 'invalid_parameter_value';
    end if;
    if v_to <= v_from then
      raise exception 'the end must be after the start' using errcode = 'invalid_parameter_value';
    end if;
    if private.time_min(v_from) % v_grid <> 0 or private.time_min(v_to) % v_grid <> 0 then
      raise exception 'times must be on the % minute grid', v_grid using errcode = 'invalid_parameter_value';
    end if;
    v_vis := case when jsonb_typeof(r -> 'visibleTo') = 'array'
                  then private.clean_visible_to(array(select x::uuid from jsonb_array_elements_text(r -> 'visibleTo') x))
             end;
    if exists (select 1 from public.week_template_rows
               where template_id = v_id and weekday = v_day and start_time < v_to and v_from < end_time) then
      raise exception 'template rows overlap' using errcode = 'invalid_parameter_value';
    end if;
    insert into public.week_template_rows (template_id, user_id, weekday, start_time, end_time, visible_to)
    values (v_id, v_me, v_day, v_from, v_to, v_vis);
  end loop;
  return v_id;
end $$;

-- Delete a template. Slots it already filled in stay.
create function public.delete_week_template(p_id uuid) returns void
language plpgsql security definer set search_path = ''
as $$
begin
  perform private.require_member();
  delete from public.week_templates where id = p_id and user_id = auth.uid();
end $$;

-- My templates by name, each with its rows (visible-to kept to current partners).
create function public.my_week_templates()
returns table (id uuid, name text, updated_at timestamptz, rows jsonb)
language sql stable security definer set search_path = ''
as $$
  select t.id, t.name, t.updated_at,
    coalesce((
      select jsonb_agg(jsonb_build_object(
               'weekday', r.weekday,
               'from', to_char(r.start_time, 'HH24:MI'),
               'to', case when private.time_min(r.end_time) = 1440 then '24:00' else to_char(r.end_time, 'HH24:MI') end,
               'visibleTo', to_jsonb(private.keep_partners(r.visible_to)))
             order by r.weekday, r.start_time)
      from public.week_template_rows r where r.template_id = t.id), '[]')
  from public.week_templates t
  where private.session_ok() and t.user_id = auth.uid()
  order by lower(t.name), t.created_at
$$;

-- Apply a template to every week from p_from to p_to (local dates, both included).
-- Per date × row: past rows (start already passed) are skipped; otherwise the row's time minus
-- my appointments and minus time I already have open is added with the row's choice.
-- added = rows that wrote something, skipped = rows that wrote nothing. One notice per partner.
create function public.apply_week_template(p_template uuid, p_from date, p_to date, p_action uuid default null)
returns table (added integer, skipped integer)
language plpgsql security definer set search_path = ''
as $$
declare
  v_me      uuid := auth.uid();
  v_tz      text := private.setting_text('calendar.timeZone');
  v_added   integer := 0;
  v_skipped integer := 0;
  v_w       tstzrange;
  v_pids    uuid[];
  v_before  tstzmultirange[];
  v_s       timestamptz;
  v_e       timestamptz;
  v_free    tstzmultirange;
  v_vis     uuid[];
  d         date;
  r         record;
  x         tstzrange;
begin
  perform private.require_member();
  if not exists (select 1 from public.week_templates t where t.id = p_template and t.user_id = v_me) then
    raise exception 'not your template' using errcode = 'insufficient_privilege';
  end if;
  if p_from is null or p_to is null or p_to < p_from then
    raise exception 'template dates: to must be on or after from' using errcode = 'invalid_parameter_value';
  end if;
  if p_to - p_from + 1 > private.setting_int('schedule.maxApplyDays') then
    raise exception 'template dates span more than % days', private.setting_int('schedule.maxApplyDays')
      using errcode = 'invalid_parameter_value';
  end if;

  v_w := tstzrange(p_from::timestamp at time zone v_tz, (p_to + 1)::timestamp at time zone v_tz, '[)');
  select pids, views into v_pids, v_before from private.partner_views(v_w);

  for d in select g::date from generate_series(p_from::timestamp, p_to::timestamp, interval '1 day') g loop
    for r in
      select tr.start_time, tr.end_time, tr.visible_to from public.week_template_rows tr
      where tr.template_id = p_template and tr.weekday = extract(dow from d)::integer
      order by tr.start_time
    loop
      v_s := (d + r.start_time) at time zone v_tz;
      v_e := (d + r.end_time) at time zone v_tz;
      if v_s <= now() then
        v_skipped := v_skipped + 1;
        continue;
      end if;
      v_free := tstzmultirange(tstzrange(v_s, v_e, '[)'))
                - private.busy_time(v_me, tstzrange(v_s, v_e, '[)'))
                - private.open_time_for(v_me, v_me, tstzrange(v_s, v_e, '[)'));
      if isempty(v_free) then
        v_skipped := v_skipped + 1;
        continue;
      end if;
      v_vis := private.keep_partners(r.visible_to);
      for x in select unnest(v_free) loop
        perform private.add_slot(lower(x), upper(x), v_vis);
      end loop;
      v_added := v_added + 1;
    end loop;
  end loop;

  perform private.note_changes(coalesce(p_action, gen_random_uuid()), v_w, v_pids, v_before);
  return query select v_added, v_skipped;
end $$;

-- -----------------------------------------------------------------------------
-- 5. Reading and answering notices
-- -----------------------------------------------------------------------------

-- My notices, newest first (answered ones are the archive). Removes answered rows older than
-- schedule.noticeKeepDays (anyone's: cheap, keeps the table small), and unanswered ones whose
-- times all ended that long ago.
create function public.my_schedule_notices()
returns table (
  id uuid, actor_id uuid, actor_name text, created_at timestamptz, opened jsonb, removed jsonb,
  seen boolean, outcome text, can_open_same boolean, remove_choice text, kind text
)
language plpgsql security definer set search_path = ''
as $$
declare v_cutoff timestamptz := now() - make_interval(days => private.setting_int('schedule.noticeKeepDays'));
begin
  if not private.session_ok() then
    return;
  end if;
  delete from public.schedule_notices n
  where (n.outcome is not null and n.answered_at < v_cutoff)
     or (n.outcome is null and upper(n.opened + n.removed) < v_cutoff);

  return query
  select n.id, n.actor_id, p.first_name, n.created_at,
         private.spans_json(n.opened), private.spans_json(n.removed),
         n.seen_at is not null, n.outcome,
         n.kind = 'change' and (n.outcome is null or n.outcome = 'not_now')
           and not isempty(private.open_same_target(n.actor_id, n.opened)),
         case when n.outcome is null and n.kind = 'change' then private.removal_choice(n.actor_id, n.removed) end,
         n.kind
  from public.schedule_notices n
  left join public.profiles p on p.user_id = n.actor_id
  where n.recipient_id = auth.uid()
  order by n.created_at desc;
end $$;

-- How many notices count on the inbox icon: not seen and not answered.
create function public.schedule_notice_count() returns integer
language sql stable security definer set search_path = ''
as $$
  select count(*)::integer from public.schedule_notices
  where private.session_ok() and recipient_id = auth.uid() and seen_at is null and outcome is null
$$;

-- The inbox was opened: every notice I have now stops counting.
create function public.mark_notices_seen() returns void
language plpgsql security definer set search_path = ''
as $$
begin
  perform private.require_member();
  update public.schedule_notices set seen_at = now()
  where recipient_id = auth.uid() and seen_at is null;
end $$;

-- A notice of mine, locked for answering.
create function private.my_notice(p_notice uuid) returns public.schedule_notices
language plpgsql security definer set search_path = ''
as $$
declare n public.schedule_notices;
begin
  select * into n from public.schedule_notices where id = p_notice and recipient_id = auth.uid() for update;
  if not found then
    raise exception 'not your notice' using errcode = 'insufficient_privilege';
  end if;
  if not private.are_partners(n.actor_id) then
    raise exception 'not your partner' using errcode = 'insufficient_privilege';
  end if;
  return n;
end $$;

-- Open the Same (an approval): open the notice's still-possible times for me, visible to the partner.
-- Time I already have open (hidden from the partner) is shown to them too; new time is visible
-- only to them. added = spans written; skipped = the notice's future spans with nothing written.
-- The partner gets a notice of their own (both ways).
create function public.open_the_same(p_notice uuid, p_action uuid default null)
returns table (added integer, skipped integer)
language plpgsql security definer set search_path = ''
as $$
declare
  n        public.schedule_notices;
  v_me     uuid := auth.uid();
  v_action uuid := coalesce(p_action, gen_random_uuid());
  v_target tstzmultirange;
  v_rest   tstzmultirange;
  v_w      tstzrange;
  v_pids   uuid[];
  v_before tstzmultirange[];
  v_added  integer := 0;
  v_future integer;
  x        tstzrange;
  s        record;
begin
  perform private.require_member();
  n := private.my_notice(p_notice);
  if n.outcome is not null and n.outcome <> 'not_now' then
    raise exception 'notice already answered' using errcode = 'object_not_in_prerequisite_state';
  end if;
  if isempty(n.opened) then
    raise exception 'nothing to open' using errcode = 'object_not_in_prerequisite_state';
  end if;

  v_target := private.open_same_target(n.actor_id, n.opened);
  select count(*) into v_future from unnest(n.opened) o where upper(o) > now();

  v_w := tstzrange(lower(n.opened), upper(n.opened), '[)');
  select pids, views into v_pids, v_before from private.partner_views(v_w);

  for x in select unnest(v_target) loop
    v_rest := tstzmultirange(x) - private.open_time_for(v_me, v_me, x);
    -- My slots already there (not shown to the partner): add the partner to who sees them.
    for s in
      select a.during * x as part, a.visible_to from public.availability a
      where a.user_id = v_me and a.during && x
    loop
      perform private.add_slot(lower(s.part), upper(s.part),
        (select array_agg(distinct y order by y) from unnest(s.visible_to || n.actor_id) y));
    end loop;
    for s in select unnest(v_rest) as part loop
      perform private.add_slot(lower(s.part), upper(s.part), array[n.actor_id]);
    end loop;
    v_added := v_added + 1;
  end loop;

  perform private.note_changes(v_action, v_w, v_pids, v_before);
  -- What the partner hears about this: "<me> approved your open slots …".
  update public.schedule_notices set kind = 'approved' where action_id = v_action and actor_id = v_me;
  update public.schedule_notices set outcome = 'opened_same', answered_at = now(), seen_at = coalesce(seen_at, now())
  where id = n.id;
  return query select v_added,
    (select count(*)::integer from unnest(n.opened) o
     where upper(o) > now() and not exists (select 1 from unnest(v_target) t where t && o));
end $$;

-- Remove Mine Too / Stop Showing It: for the notice's removed (still future) times, my slots
-- seen only by the partner are removed (not over my appointments); slots also seen by others
-- stop showing to the partner. Only the same hours are touched.
create function public.match_removal(p_notice uuid, p_action uuid default null) returns text
language plpgsql security definer set search_path = ''
as $$
declare
  n         public.schedule_notices;
  v_me      uuid := auth.uid();
  v_w       tstzrange;
  v_pids    uuid[];
  v_before  tstzmultirange[];
  v_removed boolean := false;
  v_stopped boolean := false;
  v_outcome text;
  v_vis     uuid[];
  s         record;
  p         tstzrange;
begin
  perform private.require_member();
  n := private.my_notice(p_notice);
  if n.outcome is not null then
    raise exception 'notice already answered' using errcode = 'object_not_in_prerequisite_state';
  end if;
  if isempty(n.removed) or upper(n.removed) <= now() then
    v_outcome := 'ok';
  else
    v_w := tstzrange(greatest(lower(n.removed), now()), upper(n.removed), '[)');
    select pids, views into v_pids, v_before from private.partner_views(v_w);
    for s in
      select a.during, a.visible_to from public.availability a
      where a.user_id = v_me and a.during && v_w
        and (a.visible_to is null or n.actor_id = any (a.visible_to))
    loop
      if private.only_actor_sees(s.visible_to, n.actor_id) then
        for p in select unnest(tstzmultirange(s.during) * n.removed * tstzmultirange(v_w)
                               - private.busy_time(v_me, v_w)) loop
          perform private.remove_slot(lower(p), upper(p));
          v_removed := true;
        end loop;
      else
        v_vis := case when s.visible_to is null
                   then coalesce((select array_agg(x order by x) from private.partners_of(v_me) x where x <> n.actor_id), '{}')
                   else array_remove(s.visible_to, n.actor_id) end;
        for p in select unnest(tstzmultirange(s.during) * n.removed * tstzmultirange(v_w)) loop
          perform private.add_slot(lower(p), upper(p), v_vis);
          v_stopped := true;
        end loop;
      end if;
    end loop;
    perform private.note_changes(coalesce(p_action, gen_random_uuid()), v_w, v_pids, v_before);
    v_outcome := case when v_removed then 'removed_mine' when v_stopped then 'stopped_showing' else 'ok' end;
  end if;
  update public.schedule_notices set outcome = v_outcome, answered_at = now(), seen_at = coalesce(seen_at, now())
  where id = n.id;
  return v_outcome;
end $$;

-- OK or Not Now: the notice moves to the archive; nothing else changes.
create function public.dismiss_notice(p_notice uuid, p_outcome text) returns void
language plpgsql security definer set search_path = ''
as $$
begin
  perform private.require_member();
  if p_outcome not in ('ok', 'not_now') then
    raise exception 'notice answer is not valid' using errcode = 'invalid_parameter_value';
  end if;
  update public.schedule_notices set outcome = p_outcome, answered_at = now(), seen_at = coalesce(seen_at, now())
  where id = p_notice and recipient_id = auth.uid() and (outcome is null or outcome = 'not_now');
end $$;

-- -----------------------------------------------------------------------------
-- 6. Who may call what
-- -----------------------------------------------------------------------------
revoke execute on all functions in schema private from public, anon;
grant execute on function private.are_partners(uuid) to authenticated;

revoke execute on function
  public.add_availability(timestamptz, timestamptz, uuid[], uuid),
  public.remove_availability(timestamptz, timestamptz, uuid),
  public.save_week_template(uuid, text, jsonb),
  public.delete_week_template(uuid),
  public.my_week_templates(),
  public.apply_week_template(uuid, date, date, uuid),
  public.my_schedule_notices(),
  public.schedule_notice_count(),
  public.mark_notices_seen(),
  public.open_the_same(uuid, uuid),
  public.match_removal(uuid, uuid),
  public.dismiss_notice(uuid, text)
from public, anon;
grant execute on function
  public.add_availability(timestamptz, timestamptz, uuid[], uuid),
  public.remove_availability(timestamptz, timestamptz, uuid),
  public.save_week_template(uuid, text, jsonb),
  public.delete_week_template(uuid),
  public.my_week_templates(),
  public.apply_week_template(uuid, date, date, uuid),
  public.my_schedule_notices(),
  public.schedule_notice_count(),
  public.mark_notices_seen(),
  public.open_the_same(uuid, uuid),
  public.match_removal(uuid, uuid),
  public.dismiss_notice(uuid, text)
to authenticated;
