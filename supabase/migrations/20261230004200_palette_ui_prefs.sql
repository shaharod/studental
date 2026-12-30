-- Redesign 2 (migration 42): the color palette and small display choices, per user (same on every device).

alter table public.profiles
  -- Color Theme; null = never chosen = the app's default palette.
  add column palette text,
  -- Display choices, one key each (config uiPrefs): {"homeCoursesView": "rings", "hiddenTips": ["addCourses"]}
  add column ui_prefs jsonb not null default '{}'::jsonb check (jsonb_typeof(ui_prefs) = 'object');

-- Is this one of the values in a comma-separated setting?
create function private.setting_lists(p_key text, p_value text) returns boolean
language sql stable security definer set search_path = ''
as $$ select coalesce(p_value = any(string_to_array(private.setting_text(p_key), ',')), false) $$;
revoke all on function private.setting_lists(text, text) from public, anon, authenticated;

-- Account Settings -> Color Theme.
create function public.set_my_palette(p_palette text) returns void
language plpgsql security definer set search_path = ''
as $$
begin
  if not private.session_ok() then
    raise exception 'not logged in' using errcode = 'insufficient_privilege';
  end if;
  if not private.setting_lists('appearance.palettes', p_palette) then
    raise exception 'unknown palette' using errcode = 'invalid_parameter_value';
  end if;
  update public.profiles set palette = p_palette where user_id = auth.uid();
end $$;
revoke all on function public.set_my_palette(text) from public, anon;
grant execute on function public.set_my_palette(text) to authenticated;

-- Set ONE display choice; the others stay as they are.
-- homeCoursesView: one of uiPrefs.homeCoursesView. hiddenTips: a list of uiPrefs.hiddenTips, each once.
create function public.set_my_ui_pref(p_key text, p_value jsonb) returns void
language plpgsql security definer set search_path = ''
as $$
declare v_ok boolean := false;
begin
  if not private.session_ok() then
    raise exception 'not logged in' using errcode = 'insufficient_privilege';
  end if;
  if p_key = 'homeCoursesView' and jsonb_typeof(p_value) = 'string' then
    v_ok := private.setting_lists('uiPrefs.homeCoursesView', p_value #>> '{}');
  elsif p_key = 'hiddenTips' and jsonb_typeof(p_value) = 'array' then
    select coalesce(bool_and(jsonb_typeof(e) = 'string' and private.setting_lists('uiPrefs.hiddenTips', e #>> '{}')), true)
           and count(*) = count(distinct e)
      into v_ok from jsonb_array_elements(p_value) e;
  end if;
  if not v_ok then
    raise exception 'unknown display choice' using errcode = 'invalid_parameter_value';
  end if;
  update public.profiles set ui_prefs = ui_prefs || jsonb_build_object(p_key, p_value) where user_id = auth.uid();
end $$;
revoke all on function public.set_my_ui_pref(text, jsonb) from public, anon;
grant execute on function public.set_my_ui_pref(text, jsonb) to authenticated;

-- The patient's booking page is drawn in the student's palette: the same function, plus 'palette'
-- (null = default) wherever the student is known. Still never the procedure, the patient or their code.
create or replace function public.public_booking_page(p_token text) returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
declare
  v_link  public.booking_links;
  v_name  text;
  v_palette text;
  v_appt  public.appointments;
  v_base  jsonb;
begin
  select * into v_link from public.booking_links where token = p_token;
  if not found or p_token is null then
    return jsonb_build_object('state', 'inactive', 'ownerName', null);
  end if;
  select nullif(btrim(first_name || ' ' || last_name), ''), palette into v_name, v_palette
  from public.profiles where user_id = v_link.owner_user_id;
  v_base := jsonb_build_object('ownerName', v_name, 'palette', v_palette, 'durationMin', v_link.duration_min,
                               'address', v_link.address, 'note', v_link.note);

  if v_link.status = 'open' then
    if v_link.date_to < private.local_today()
       or (v_link.partner_user_id is not null and not private.linked(v_link.owner_user_id, v_link.partner_user_id)) then
      return jsonb_build_object('state', 'inactive', 'ownerName', v_name, 'palette', v_palette);
    end if;
    return v_base || jsonb_build_object('state', 'choose', 'windows', coalesce(
      (select jsonb_agg(jsonb_build_object('start', lower(w), 'end', upper(w)) order by lower(w))
       from private.booking_free_windows(v_link) w), '[]'::jsonb));
  end if;

  if v_link.status in ('requested', 'booked') then
    select * into v_appt from public.appointments
    where booking_link_id = v_link.id and status::text = case v_link.status when 'requested' then 'requested' else 'scheduled' end
    limit 1;
    if found and v_appt.ends_at > now() then
      return v_base || jsonb_build_object(
        'state', case v_link.status when 'requested' then 'waiting' else 'confirmed' end,
        'appointment', jsonb_build_object('start', v_appt.starts_at, 'end', v_appt.ends_at));
    end if;
  end if;

  return jsonb_build_object('state', 'inactive', 'ownerName', v_name, 'palette', v_palette);
end $$;
