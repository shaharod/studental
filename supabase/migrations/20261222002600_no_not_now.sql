-- M2-H redesign (user 2026-12-22): "Not Now" AND "OK" are gone: opening a message already means it
-- was read. A Schedule notice offers only Open the Same (removal notices: Remove Mine Too / Stop
-- Showing It), while possible.
-- - Old 'not_now' answers become 'ok' ('ok' stays a valid outcome for old answers and for
--   match_removal when nothing of mine matched any more).
-- - An 'ok' change notice still offers Open the Same while some of its times are possible.
-- - dismiss_notice (OK / Not Now) is dropped.

update public.schedule_notices set outcome = 'ok' where outcome = 'not_now';

alter table public.schedule_notices drop constraint schedule_notices_outcome_check;
alter table public.schedule_notices add constraint schedule_notices_outcome_check
  check (outcome in ('opened_same', 'removed_mine', 'stopped_showing', 'ok'));

create or replace function public.open_the_same(p_notice uuid, p_action uuid default null)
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
  if n.outcome is not null and n.outcome <> 'ok' then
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


create or replace function public.my_inbox_notices()
returns table (
  id uuid, actor_id uuid, actor_name text, created_at timestamptz, opened jsonb, removed jsonb,
  read boolean, archived boolean, outcome text, can_open_same boolean, remove_choice text, kind text
)
language plpgsql security definer set search_path = ''
as $$
begin
  if not private.session_ok() then
    return;
  end if;
  perform private.inbox_tidy();
  return query
  select n.id, n.actor_id, p.first_name, n.created_at,
         private.spans_json(n.opened), private.spans_json(n.removed),
         n.seen_at is not null, n.archived_at is not null, n.outcome,
         n.kind = 'change' and (n.outcome is null or n.outcome = 'ok')
           and not isempty(private.open_same_target(n.actor_id, n.opened)),
         case when n.outcome is null and n.kind = 'change' then private.removal_choice(n.actor_id, n.removed) end,
         n.kind
  from public.schedule_notices n
  left join public.profiles p on p.user_id = n.actor_id
  where n.recipient_id = auth.uid() and n.deleted_at is null
  order by n.created_at desc;
end $$;


drop function public.dismiss_notice(uuid, text);
