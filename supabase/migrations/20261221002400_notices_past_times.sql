-- Migration 24: the Schedule inbox failed ("Something went wrong") when an unanswered notice's
-- times had all passed. open_same_target and removal_choice built tstzrange(greatest(start, now()),
-- end) and Postgres refuses a range whose start is after its end. Now: all in the past = nothing to
-- open or remove (match_removal already checked this).

create or replace function private.open_same_target(p_actor uuid, p_opened tstzmultirange) returns tstzmultirange
language plpgsql stable security definer set search_path = ''
as $$
declare v_w tstzrange;
begin
  if isempty(p_opened) or upper(p_opened) <= now() or not private.are_partners(p_actor) then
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

create or replace function private.removal_choice(p_actor uuid, p_removed tstzmultirange) returns text
language plpgsql stable security definer set search_path = ''
as $$
declare
  v_w tstzrange;
  v_any boolean := false;
  r record;
begin
  if isempty(p_removed) or upper(p_removed) <= now() or not private.are_partners(p_actor) then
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
