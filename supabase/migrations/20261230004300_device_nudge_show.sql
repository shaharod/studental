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
