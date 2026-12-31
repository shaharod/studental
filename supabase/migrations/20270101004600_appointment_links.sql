-- =============================================================================
-- Studental migration 46 (user, 2027-01-01): the patient's page shows the appointment's details,
-- and appointments the student books directly get such a page too.
--
--   * public_booking_page: a CONFIRMED appointment also returns the procedure and the patient's
--     code. Never while choosing or waiting. Still never a name or phone.
--     The length is the appointment's own (it may have been resized since the link was made).
--   * booking_links.direct: a link made for an appointment that was booked without one. It is born
--     "booked", so cancelling, moving, merging and expiry work as for any other link. It never
--     touches the patient's open link, and isn't in the Booking Links list (nobody chooses a time).
--   * appointment_link: the link of one of my coming appointments, made the first time it is asked for.
--   * set_appointment_link_details: the address and note the patient sees on it.
-- =============================================================================

alter table public.booking_links add column direct boolean not null default false;

-- A link's token: booking.tokenBytes random bytes, URL-safe. It ends in a letter or number: chat apps
-- may leave a last "-" or "_" out of the tappable link, and the link is the end of every message.
create function private.new_booking_token() returns text
language plpgsql volatile security definer set search_path = ''
as $$
declare v text;
begin
  loop
    v := rtrim(translate(encode(extensions.gen_random_bytes(private.setting_int('booking.tokenBytes')), 'base64'),
                         E'+/\n', '-_'), '=');
    exit when v ~ '[A-Za-z0-9]$';
  end loop;
  return v;
end $$;
revoke all on function private.new_booking_token() from public, anon, authenticated;

-- Make a link (as in migration 17), with the new token.
create or replace function public.create_booking_link(
  p_patient_id uuid, p_title text, p_duration_min integer, p_partner uuid, p_course_id uuid,
  p_date_from date, p_date_to date, p_address text, p_note text, p_starts timestamptz[]
) returns table (id uuid, token text)
language plpgsql security definer set search_path = ''
as $$
#variable_conflict use_column
declare
  v_ws      uuid := private.require_member();
  v_me      uuid := auth.uid();
  v_title   text := private.clean_title(p_title);
  v_address text := private.clean_optional(p_address, private.setting_int('booking.addressMaxLength'), 'address');
  v_note    text := private.clean_optional(p_note, private.setting_int('booking.noteMaxLength'), 'note');
  v_range   tstzrange;
  v_starts  timestamptz[];
  v_start   timestamptz;
  v_w       tstzrange;
  v_id      uuid;
  v_token   text;
  r         record;
begin
  perform private.assert_booking_input(p_duration_min, p_date_from, p_date_to);
  if not exists (select 1 from public.patients where public.patients.id = p_patient_id
                 and owner_user_id = v_me and workspace_id = v_ws) then
    raise exception 'that patient does not belong to the main member' using errcode = 'invalid_parameter_value';
  end if;
  if p_partner is not null and not private.are_partners(p_partner) then
    raise exception 'that person is not your partner' using errcode = 'insufficient_privilege';
  end if;
  if p_course_id is not null and not exists (
    select 1 from public.courses where public.courses.id = p_course_id and user_id = v_me
  ) then
    raise exception 'not my course' using errcode = 'foreign_key_violation';
  end if;

  select coalesce(array_agg(distinct s order by s), '{}') into v_starts from unnest(p_starts) s where s is not null;
  if cardinality(v_starts) = 0 then
    raise exception 'pick at least one booking window' using errcode = 'invalid_parameter_value';
  end if;
  if cardinality(v_starts) > private.setting_int('booking.maxWindows') then
    raise exception 'too many booking windows (max %)', private.setting_int('booking.maxWindows')
      using errcode = 'invalid_parameter_value';
  end if;

  v_range := private.local_dates_range(p_date_from, p_date_to);
  foreach v_start in array v_starts loop
    v_w := tstzrange(v_start, v_start + make_interval(mins => p_duration_min), '[)');
    perform private.assert_valid_range(lower(v_w), upper(v_w));
    if not (v_range @> v_w) or not private.booking_window_ok(v_me, p_partner, v_w) then
      raise exception 'a booking window is not free at that time' using errcode = 'check_violation';
    end if;
  end loop;

  -- The patient's earlier open or waiting links stop working.
  for r in
    select l.id from public.booking_links l
    where l.owner_user_id = v_me and l.patient_id = p_patient_id and l.status in ('open', 'requested')
    for update
  loop
    perform private.drop_waiting_request(r.id);
    update public.booking_links set status = 'cancelled' where public.booking_links.id = r.id;
  end loop;

  v_token := private.new_booking_token();
  insert into public.booking_links (workspace_id, owner_user_id, patient_id, partner_user_id, course_id, title,
                                    duration_min, date_from, date_to, address, note, token)
  values (v_ws, v_me, p_patient_id, p_partner, p_course_id, v_title,
          p_duration_min, p_date_from, p_date_to, v_address, v_note, v_token)
  returning public.booking_links.id into v_id;

  insert into public.booking_link_windows (link_id, during)
  select v_id, tstzrange(s, s + make_interval(mins => p_duration_min), '[)') from unnest(v_starts) s;

  if v_address is not null then
    insert into public.booking_addresses (user_id, address, last_used_at) values (v_me, v_address, now())
    on conflict (user_id, address) do update set last_used_at = excluded.last_used_at;
    delete from public.booking_addresses
    where user_id = v_me and address not in (
      select address from public.booking_addresses where user_id = v_me
      order by last_used_at desc limit private.setting_int('booking.savedAddressesMax'));
  end if;

  perform private.write_audit('create', 'booking_link', v_id::text, v_ws);
  return query select v_id, v_token;
end $$;

-- A coming patient appointment of mine, locked. Raises unless it is one.
create function private.my_coming_visit(p_appointment_id uuid) returns public.appointments
language plpgsql volatile security definer set search_path = ''
as $$
declare v public.appointments;
begin
  perform private.require_member();
  perform private.assert_owner(p_appointment_id);
  select * into v from public.appointments where id = p_appointment_id for update;
  if v.kind::text <> 'patient' or v.patient_id is null or v.status::text <> 'scheduled' or v.ends_at <= now() then
    raise exception 'only a coming patient appointment has a link' using errcode = 'object_not_in_prerequisite_state';
  end if;
  return v;
end $$;

create function public.appointment_link(p_appointment_id uuid)
returns table (token text, address text, note text)
language plpgsql volatile security definer set search_path = ''
as $$
#variable_conflict use_column
declare
  v_appt  public.appointments := private.my_coming_visit(p_appointment_id);
  v_zone  text := private.setting_text('calendar.timeZone');
  v_token text;
  v_id    uuid;
begin
  return query select l.token, l.address, l.note from public.booking_links l
    where l.id = v_appt.booking_link_id and l.status = 'booked';
  if found then
    return;
  end if;

  v_token := private.new_booking_token();
  insert into public.booking_links (workspace_id, owner_user_id, patient_id, title, duration_min,
                                    date_from, date_to, token, status, direct)
  values (v_appt.workspace_id, v_appt.owner_user_id, v_appt.patient_id, coalesce(v_appt.title, ''),
          (extract(epoch from v_appt.ends_at - v_appt.starts_at) / 60)::integer,
          (v_appt.starts_at at time zone v_zone)::date, (v_appt.starts_at at time zone v_zone)::date,
          v_token, 'booked', true)
  returning public.booking_links.id into v_id;
  update public.appointments set booking_link_id = v_id where id = p_appointment_id;
  perform private.write_audit('create', 'booking_link', v_id::text, v_appt.workspace_id);
  return query select v_token, null::text, null::text;
end $$;

create function public.set_appointment_link_details(p_appointment_id uuid, p_address text, p_note text) returns void
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_appt    public.appointments := private.my_coming_visit(p_appointment_id);
  v_address text := private.clean_optional(p_address, private.setting_int('booking.addressMaxLength'), 'address');
  v_note    text := private.clean_optional(p_note, private.setting_int('booking.noteMaxLength'), 'note');
  v_me      uuid := auth.uid();
begin
  update public.booking_links set address = v_address, note = v_note
  where id = v_appt.booking_link_id and status = 'booked';
  if not found then
    raise exception 'this appointment has no link' using errcode = 'object_not_in_prerequisite_state';
  end if;
  -- Suggested next time, like the addresses of Send Booking Link.
  if v_address is not null then
    insert into public.booking_addresses (user_id, address, last_used_at) values (v_me, v_address, now())
    on conflict (user_id, address) do update set last_used_at = excluded.last_used_at;
    delete from public.booking_addresses
    where user_id = v_me and address not in (
      select address from public.booking_addresses where user_id = v_me
      order by last_used_at desc limit private.setting_int('booking.savedAddressesMax'));
  end if;
end $$;

-- The Booking Links list (as in migration 17), without the direct ones.
create or replace function public.my_booking_links(p_patient_id uuid)
returns table (id uuid, token text, status text, created_at timestamptz, date_from date, date_to date,
               title text, duration_min integer, appointment_id uuid, starts_at timestamptz, ends_at timestamptz)
language sql stable security definer set search_path = ''
as $$
  select l.id, l.token,
         case
           when l.status = 'open' and l.date_to < private.local_today() then 'expired'
           when l.status = 'requested' and (a.id is null or a.ends_at <= now()) then 'expired'
           else l.status
         end,
         l.created_at, l.date_from, l.date_to, l.title, l.duration_min, a.id, a.starts_at, a.ends_at
  from public.booking_links l
  left join lateral (
    select ap.id, ap.starts_at, ap.ends_at from public.appointments ap
    where ap.booking_link_id = l.id and ap.status::text <> 'cancelled'
    limit 1
  ) a on true
  where private.session_ok() and l.owner_user_id = auth.uid() and l.patient_id = p_patient_id and not l.direct
  order by l.created_at desc
$$;

-- The patient's page (as in migration 42), plus the procedure and code once confirmed.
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
      v_base := v_base || jsonb_build_object(
        'durationMin', (extract(epoch from v_appt.ends_at - v_appt.starts_at) / 60)::integer,
        'appointment', jsonb_build_object('start', v_appt.starts_at, 'end', v_appt.ends_at));
      if v_link.status = 'requested' then
        return v_base || jsonb_build_object('state', 'waiting');
      end if;
      return v_base || jsonb_build_object(
        'state', 'confirmed',
        'procedure', nullif(v_appt.title, ''),
        'patientCode', (select code from public.patients where id = v_appt.patient_id));
    end if;
  end if;

  return jsonb_build_object('state', 'inactive', 'ownerName', v_name, 'palette', v_palette);
end $$;

revoke all on function private.my_coming_visit(uuid) from public, anon, authenticated;
revoke all on function public.appointment_link(uuid), public.set_appointment_link_details(uuid, text, text)
  from public, anon, authenticated;
grant execute on function public.appointment_link(uuid), public.set_appointment_link_details(uuid, text, text)
  to authenticated;
