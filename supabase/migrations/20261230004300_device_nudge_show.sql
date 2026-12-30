-- "Finish Setting Up" in Account Settings: the "Add a Second Device" tip, closed with × on Home ('never'), can be
-- put back there. set_device_nudge gets one more choice, 'show'; the rest is as in migration 33. The access rights stay.
create or replace function public.set_device_nudge(p_choice text) returns void
language plpgsql volatile security definer set search_path = ''
as $$
declare v_tz text := private.setting_text('calendar.timeZone');
begin
  perform private.require_member();
  if p_choice = 'never' then
    update public.user_keys set nudge_off = true where user_id = auth.uid();
  elsif p_choice = 'later' then
    update public.user_keys
    set nudge_snoozed_until = (date_trunc('day', now() at time zone v_tz) + interval '1 day') at time zone v_tz
    where user_id = auth.uid();
  elsif p_choice = 'show' then
    update public.user_keys set nudge_off = false, nudge_snoozed_until = null where user_id = auth.uid();
  else
    raise exception 'bad choice' using errcode = 'invalid_parameter_value';
  end if;
end $$;

-- "Finish Setting Up": take ONE part off Home (p_hidden true) or put it back (false). The change is made on the
-- saved list in one step, so a page opened long ago, or two at the same time, can't undo another choice.
create function public.set_my_hidden_tip(p_tip text, p_hidden boolean) returns void
language plpgsql security definer set search_path = ''
as $$
begin
  if not private.session_ok() then
    raise exception 'not logged in' using errcode = 'insufficient_privilege';
  end if;
  if p_hidden is null or not private.setting_lists('uiPrefs.hiddenTips', p_tip) then
    raise exception 'unknown display choice' using errcode = 'invalid_parameter_value';
  end if;
  update public.profiles
  set ui_prefs = ui_prefs || jsonb_build_object('hiddenTips',
        (coalesce(ui_prefs -> 'hiddenTips', '[]'::jsonb) - p_tip)
        || case when p_hidden then jsonb_build_array(p_tip) else '[]'::jsonb end)
  where user_id = auth.uid();
end $$;
revoke all on function public.set_my_hidden_tip(text, boolean) from public, anon;
grant execute on function public.set_my_hidden_tip(text, boolean) to authenticated;
