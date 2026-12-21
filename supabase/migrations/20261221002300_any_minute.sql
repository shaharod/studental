-- Migration 23: any minute is allowed (user, 2026-12-21: "no need for that blocking").
-- Times were refused unless they sat on the 15-minute grid (appointment.gridMin). That check is
-- removed everywhere: appointments and open slots (assert_valid_range), booking-link lengths
-- (assert_booking_input) and week-template rows (save_week_template). appointment.gridMin stays
-- only as the calendar's drag step (app side); the database no longer enforces it.

create or replace function private.assert_valid_range(p_start timestamptz, p_end timestamptz) returns void
language plpgsql stable security definer set search_path = ''
as $$
begin
  if p_start is null or p_end is null or p_end <= p_start then
    raise exception 'the end must be after the start' using errcode = 'invalid_parameter_value';
  end if;
end $$;

drop function private.on_grid(timestamptz);

create or replace function private.assert_booking_input(p_duration_min integer, p_date_from date, p_date_to date) returns void
language plpgsql stable security definer set search_path = ''
as $$
begin
  if p_duration_min is null
     or p_duration_min < private.setting_int('appointment.minDurationMin')
     or p_duration_min > private.setting_int('appointment.maxDurationMin') then
    raise exception 'appointment length must be between % and % minutes',
      private.setting_int('appointment.minDurationMin'), private.setting_int('appointment.maxDurationMin')
      using errcode = 'invalid_parameter_value';
  end if;
  if p_date_from is null or p_date_to is null or p_date_to < p_date_from then
    raise exception 'the booking dates are not valid' using errcode = 'invalid_parameter_value';
  end if;
  if p_date_to < private.local_today() then
    raise exception 'the booking dates are in the past' using errcode = 'invalid_parameter_value';
  end if;
  if p_date_to - p_date_from + 1 > private.setting_int('booking.maxRangeDays') then
    raise exception 'the booking dates span more than % days', private.setting_int('booking.maxRangeDays')
      using errcode = 'invalid_parameter_value';
  end if;
end $$;

create or replace function public.save_week_template(p_id uuid, p_name text, p_rows jsonb) returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  v_me   uuid := auth.uid();
  v_name text := btrim(coalesce(p_name, ''));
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
