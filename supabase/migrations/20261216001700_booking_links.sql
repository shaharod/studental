-- =============================================================================
-- Studental migration 17 (M2-F, user + the pilot client, 2026-12-16): booking links.
--
-- Meredith (the main) sends a patient a link; the patient picks one of the windows she offers and
-- requests it; she approves. See "M2-F – Booking link: design" in docs/PLAN.md and
-- docs/booking-contract.md.
--
--   * booking_links: one link = one appointment. The token is stored as is (readable only by
--     its owner): Decline sends the same link again, and the public page shows nothing private.
--   * booking_link_windows: the windows she left ticked (each exactly the link's length).
--   * A request is a normal patient appointment with the new status 'requested'. Its
--     participants are active, so the no-double-booking rule holds the time at once.
--     Approve = 'scheduled'. Decline = the appointment is deleted, the link is open again.
--     A waiting request whose end has passed has lapsed: left out of requests, inactive for
--     the patient, never offered for course review.
--   * booking_addresses: addresses she used before (suggestions).
--   * private.booking_rate_hits + public_booking_rate_hit: limits on repeated tries.
--   * The public page reaches the database only through public_booking_page and
--     public_request_booking, which only the service role may call (src/server/admin/*).
--
-- PRIVACY: nothing here holds a patient name or phone. The public functions never return the
-- procedure, the patient or their code.
--
-- NOTE: the new enum value can't be used in this same transaction by anything parsed now
-- (SQL-language functions, index predicates), so those compare status::text.
-- =============================================================================

alter type public.appointment_status add value if not exists 'requested' before 'cancelled';

-- -----------------------------------------------------------------------------
-- 1. Tables
-- -----------------------------------------------------------------------------
create table public.booking_links (
  id              uuid primary key default gen_random_uuid(),
  workspace_id    uuid not null references public.workspaces (id) on delete cascade,
  owner_user_id   uuid not null references auth.users (id) on delete cascade,
  patient_id      uuid not null references public.patients (id) on delete cascade,
  partner_user_id uuid references auth.users (id) on delete set null,
  course_id       uuid,
  title           text not null,
  duration_min    integer not null check (duration_min > 0),
  date_from       date not null,
  date_to         date not null,
  address         text,
  note            text,
  token           text not null unique,
  status          text not null default 'open' check (status in ('open', 'requested', 'booked', 'cancelled')),
  created_at      timestamptz not null default now(),
  check (date_to >= date_from),
  -- Only one of the owner's courses; deleting the course just drops it from the link.
  foreign key (course_id, owner_user_id) references public.courses (id, user_id) on delete set null (course_id)
);
create index booking_links_owner_patient on public.booking_links (owner_user_id, patient_id, created_at desc);

create table public.booking_link_windows (
  link_id uuid not null references public.booking_links (id) on delete cascade,
  during  tstzrange not null check (not isempty(during) and lower_inc(during) and not upper_inc(during)),
  primary key (link_id, during)
);

alter table public.appointments
  add column booking_link_id uuid references public.booking_links (id) on delete set null;
-- One live (waiting or booked) appointment per link.
create unique index appointments_one_per_link on public.appointments (booking_link_id)
  where booking_link_id is not null and status <> 'cancelled';
grant select (booking_link_id) on public.appointments to authenticated;

create table public.booking_addresses (
  user_id      uuid not null references auth.users (id) on delete cascade,
  address      text not null,
  last_used_at timestamptz not null default now(),
  primary key (user_id, address)
);

create table private.booking_rate_hits (
  ip_hash text not null,
  at      timestamptz not null default now()
);
create index booking_rate_hits_ip on private.booking_rate_hits (ip_hash, at);
create index booking_rate_hits_at on private.booking_rate_hits (at);

-- Clients only read their own rows; every write goes through the functions below.
alter table public.booking_links        enable row level security;
alter table public.booking_link_windows enable row level security;
alter table public.booking_addresses    enable row level security;
alter table private.booking_rate_hits   enable row level security;   -- no policies: nobody but the functions

revoke all on public.booking_links, public.booking_link_windows, public.booking_addresses from anon, authenticated;
revoke all on private.booking_rate_hits from public, anon, authenticated;
grant select on public.booking_links, public.booking_link_windows, public.booking_addresses to authenticated;

create policy booking_links_mine on public.booking_links for select to authenticated
  using (private.session_ok() and owner_user_id = auth.uid());
create policy booking_link_windows_mine on public.booking_link_windows for select to authenticated
  using (private.session_ok() and exists (
    select 1 from public.booking_links l where l.id = link_id and l.owner_user_id = auth.uid()));
create policy booking_addresses_mine on public.booking_addresses for select to authenticated
  using (private.session_ok() and user_id = auth.uid());

-- -----------------------------------------------------------------------------
-- 2. Helpers
-- -----------------------------------------------------------------------------

-- Today, in the calendar's time zone.
create function private.local_today() returns date
language sql stable security definer set search_path = ''
as $$ select (now() at time zone private.setting_text('calendar.timeZone'))::date $$;

-- From the start of p_from to the end of p_to (local dates), as one range.
create function private.local_dates_range(p_from date, p_to date) returns tstzrange
language sql stable security definer set search_path = ''
as $$
  select tstzrange(p_from::timestamp at time zone private.setting_text('calendar.timeZone'),
                   (p_to + 1)::timestamp at time zone private.setting_text('calendar.timeZone'), '[)')
$$;

-- The earliest a window may start (booking.minNoticeHours from now).
create function private.booking_earliest() returns timestamptz
language sql stable security definer set search_path = ''
as $$ select now() + make_interval(hours => private.setting_int('booking.minNoticeHours')) $$;

-- Optional text: trimmed; empty = null; too long = error.
create function private.clean_optional(p_text text, p_max integer, p_what text) returns text
language plpgsql immutable security definer set search_path = ''
as $$
declare v text := nullif(btrim(coalesce(p_text, '')), '');
begin
  if v is not null and char_length(v) > p_max then
    raise exception 'the % is too long (max % characters)', p_what, p_max using errcode = 'invalid_parameter_value';
  end if;
  return v;
end $$;

-- Two people are partners (not tied to the caller, for the service-role functions).
create function private.linked(p_one uuid, p_two uuid) returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (select 1 from public.partner_links
                 where user_a = least(p_one, p_two) and user_b = greatest(p_one, p_two))
$$;

-- Is this window free for the link right now? Inside the owner's open slots (with a partner:
-- each slot visible to the other, and the partner open too), nobody in it busy, and far
-- enough ahead. The same rule when offering, showing and requesting.
create function private.booking_window_ok(p_owner uuid, p_partner uuid, p_w tstzrange) returns boolean
language sql stable security definer set search_path = ''
as $$
  select lower(p_w) >= private.booking_earliest()
     and private.open_time_for(p_owner, coalesce(p_partner, p_owner), p_w) @> p_w
     and not (private.busy_time(p_owner, p_w) && p_w)
     and (p_partner is null or (
           private.linked(p_owner, p_partner)
       and private.open_time_for(p_partner, p_owner, p_w) @> p_w
       and not (private.busy_time(p_partner, p_w) && p_w)))
$$;

-- Removes a link's waiting request (the time is free again).
create function private.drop_waiting_request(p_link_id uuid) returns void
language sql volatile security definer set search_path = ''
as $$
  delete from public.appointments where booking_link_id = p_link_id and status::text = 'requested'
$$;

-- The duration and dates of a link, checked. Raises on bad input.
create function private.assert_booking_input(p_duration_min integer, p_date_from date, p_date_to date) returns void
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
  if p_duration_min % private.setting_int('appointment.gridMin') <> 0 then
    raise exception 'times must be on the % minute grid', private.setting_int('appointment.gridMin')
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

-- -----------------------------------------------------------------------------
-- 3. Meredith's functions (logged in)
-- -----------------------------------------------------------------------------

-- What the windows are cut from, between two local dates: rows of kind 'open' (my open time,
-- with a partner: the time we are both open, each slot visible to the other) and 'busy' (my
-- appointments, and the partner's). The app cuts them (src/lib/booking/windows.ts); the
-- database checks every window again when the link is made.
create function public.booking_window_candidates(p_date_from date, p_date_to date, p_partner uuid default null)
returns table (kind text, starts_at timestamptz, ends_at timestamptz)
language plpgsql stable security definer set search_path = ''
as $$
declare
  v_me  uuid := auth.uid();
  v_win tstzrange;
  v_open tstzmultirange;
  v_busy tstzmultirange;
begin
  perform private.require_member();
  if p_date_from is null or p_date_to is null or p_date_to < p_date_from
     or p_date_to - p_date_from + 1 > private.setting_int('booking.maxRangeDays') then
    raise exception 'the booking dates are not valid' using errcode = 'invalid_parameter_value';
  end if;
  if p_partner is not null and not private.are_partners(p_partner) then
    raise exception 'that person is not your partner' using errcode = 'insufficient_privilege';
  end if;
  v_win := private.local_dates_range(p_date_from, p_date_to);
  v_open := private.open_time_for(v_me, coalesce(p_partner, v_me), v_win);
  v_busy := private.busy_time(v_me, v_win);
  if p_partner is not null then
    v_open := v_open * private.open_time_for(p_partner, v_me, v_win);
    v_busy := v_busy + private.busy_time(p_partner, v_win);
  end if;
  return query
    select 'open'::text, lower(x), upper(x) from unnest(v_open) x
    union all
    select 'busy'::text, lower(x), upper(x) from unnest(v_busy) x
    order by 2, 1;
end $$;

-- Make a link. Turns off this patient's earlier open or waiting links (a waiting request on
-- one is removed). Returns the link's id and its token.
create function public.create_booking_link(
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

  -- booking.tokenBytes random bytes, URL-safe.
  v_token := rtrim(translate(encode(extensions.gen_random_bytes(private.setting_int('booking.tokenBytes')), 'base64'),
                             E'+/\n', '-_'), '=');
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

-- Cancel a link (the trash can). A waiting request on it is removed; a booked appointment
-- stays (she cancels appointments on the calendar).
create function public.cancel_booking_link(p_link_id uuid) returns void
language plpgsql security definer set search_path = ''
as $$
declare v_ws uuid := private.require_member();
begin
  perform 1 from public.booking_links where id = p_link_id and owner_user_id = auth.uid() for update;
  if not found then
    raise exception 'not your booking link' using errcode = 'insufficient_privilege';
  end if;
  perform private.drop_waiting_request(p_link_id);
  update public.booking_links set status = 'cancelled' where id = p_link_id;
  perform private.write_audit('cancel', 'booking_link', p_link_id::text, v_ws);
end $$;

-- A patient's links, newest first. Status as she sees it: open past its dates, or waiting
-- past its time = 'expired'. The appointment: the waiting or booked one, if any.
create function public.my_booking_links(p_patient_id uuid)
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
  where private.session_ok() and l.owner_user_id = auth.uid() and l.patient_id = p_patient_id
  order by l.created_at desc
$$;

-- Requests waiting for me (I am the main), soonest first. Lapsed ones (ended) are left out.
create function public.my_booking_requests()
returns table (appointment_id uuid, link_id uuid, token text, patient_id uuid, patient_code text, title text,
               starts_at timestamptz, ends_at timestamptz, partner_id uuid, address text)
language sql stable security definer set search_path = ''
as $$
  select a.id, l.id, l.token, a.patient_id, pt.code, a.title, a.starts_at, a.ends_at,
         (select p.user_id from public.appointment_participants p
          where p.appointment_id = a.id and p.user_id <> a.owner_user_id and p.is_active limit 1),
         l.address
  from public.appointments a
  join public.booking_links l on l.id = a.booking_link_id
  join public.patients pt on pt.id = a.patient_id
  where private.session_ok() and a.owner_user_id = auth.uid()
    and a.status::text = 'requested' and a.ends_at > now()
  order by a.starts_at
$$;

-- A waiting request of mine, locked. Raises unless it is one.
create function private.my_waiting_request(p_appointment_id uuid)
returns table (link_id uuid, patient_id uuid, starts_at timestamptz, ends_at timestamptz, address text, token text)
language plpgsql volatile security definer set search_path = ''
as $$
#variable_conflict use_column
begin
  perform private.require_member();
  return query
    select l.id, a.patient_id, a.starts_at, a.ends_at, l.address, l.token
    from public.appointments a
    join public.booking_links l on l.id = a.booking_link_id
    where a.id = p_appointment_id and a.owner_user_id = auth.uid() and a.status = 'requested'
    for update of a, l;
  if not found then
    raise exception 'not a booking request of yours' using errcode = 'insufficient_privilege';
  end if;
end $$;

-- Approve: the waiting appointment becomes a normal one; the link is booked.
-- Returns what the WhatsApp reply needs.
create function public.approve_booking_request(p_appointment_id uuid)
returns table (patient_id uuid, starts_at timestamptz, ends_at timestamptz, address text, token text)
language plpgsql security definer set search_path = ''
as $$
#variable_conflict use_column
declare v record;
begin
  select * into v from private.my_waiting_request(p_appointment_id);
  if v.ends_at <= now() then
    raise exception 'this booking request has lapsed' using errcode = 'object_not_in_prerequisite_state';
  end if;
  update public.appointments set status = 'scheduled' where id = p_appointment_id;
  update public.booking_links set status = 'booked' where id = v.link_id;
  return query select v.patient_id, v.starts_at, v.ends_at, v.address, v.token;
end $$;

-- Decline: the waiting appointment is removed (the time is free again) and the same link
-- works again. Returns what the WhatsApp reply needs (the declined time, the token).
create function public.decline_booking_request(p_appointment_id uuid)
returns table (patient_id uuid, starts_at timestamptz, ends_at timestamptz, address text, token text)
language plpgsql security definer set search_path = ''
as $$
#variable_conflict use_column
declare v record;
begin
  select * into v from private.my_waiting_request(p_appointment_id);
  delete from public.appointments where id = p_appointment_id;
  update public.booking_links set status = 'open' where id = v.link_id;
  return query select v.patient_id, v.starts_at, v.ends_at, v.address, v.token;
end $$;

-- Addresses I used on earlier links, most recent first.
create function public.my_booking_addresses() returns setof text
language sql stable security definer set search_path = ''
as $$
  select address from public.booking_addresses
  where private.session_ok() and user_id = auth.uid()
  order by last_used_at desc
  limit private.setting_int('booking.savedAddressesMax')
$$;

-- -----------------------------------------------------------------------------
-- 4. A link follows its appointment
--    Booked appointment cancelled on the calendar -> the link is cancelled.
--    Waiting appointment cancelled on the calendar -> like Decline: the link is open again.
-- -----------------------------------------------------------------------------
create function private.booking_link_follows_appointment() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if new.booking_link_id is not null and new.status = 'cancelled' and old.status <> 'cancelled' then
    update public.booking_links
    set status = case when old.status = 'requested' then 'open' else 'cancelled' end
    where id = new.booking_link_id and status in ('requested', 'booked');
  end if;
  return new;
end $$;

create trigger appointments_booking_link_follows
  after update of status on public.appointments
  for each row execute function private.booking_link_follows_appointment();

-- -----------------------------------------------------------------------------
-- 5. The PUBLIC page (service role only, from src/server/admin/booking.ts)
-- -----------------------------------------------------------------------------

-- Offered windows of an open link that are still free, soonest first.
create function private.booking_free_windows(p_link public.booking_links) returns setof tstzrange
language sql stable security definer set search_path = ''
as $$
  select w.during from public.booking_link_windows w
  where w.link_id = p_link.id
    and private.booking_window_ok(p_link.owner_user_id, p_link.partner_user_id, w.during)
  order by lower(w.during)
$$;

-- What the patient's page shows, as JSON:
--   { state: 'choose', ownerName, durationMin, address, note, windows: [{start, end}] }
--   { state: 'waiting' | 'confirmed', ownerName, durationMin, address, note, appointment: {start, end} }
--   { state: 'inactive', ownerName }   (cancelled, replaced, expired, lapsed, past, or a wrong code)
-- Never the procedure, the patient or their code.
create function public.public_booking_page(p_token text) returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
declare
  v_link  public.booking_links;
  v_name  text;
  v_appt  public.appointments;
  v_base  jsonb;
begin
  select * into v_link from public.booking_links where token = p_token;
  if not found or p_token is null then
    return jsonb_build_object('state', 'inactive', 'ownerName', null);
  end if;
  select nullif(btrim(first_name || ' ' || last_name), '') into v_name
  from public.profiles where user_id = v_link.owner_user_id;
  v_base := jsonb_build_object('ownerName', v_name, 'durationMin', v_link.duration_min,
                               'address', v_link.address, 'note', v_link.note);

  if v_link.status = 'open' then
    if v_link.date_to < private.local_today()
       or (v_link.partner_user_id is not null and not private.linked(v_link.owner_user_id, v_link.partner_user_id)) then
      return jsonb_build_object('state', 'inactive', 'ownerName', v_name);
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

  return jsonb_build_object('state', 'inactive', 'ownerName', v_name);
end $$;

-- The patient requests the offered window that starts at p_start. Holds the time at once.
-- Returns 'ok', 'taken' (that window is no longer free: someone else got it, or the time
-- changed) or 'inactive' (the link no longer takes requests).
create function public.public_request_booking(p_token text, p_start timestamptz) returns text
language plpgsql security definer set search_path = ''
as $$
declare
  v_link public.booking_links;
  v_w    tstzrange;
  v_ws   uuid;
  v_id   uuid;
begin
  select * into v_link from public.booking_links where token = p_token for update;  -- one request at a time per link
  if not found or p_token is null or v_link.status <> 'open' or v_link.date_to < private.local_today()
     or (v_link.partner_user_id is not null and not private.linked(v_link.owner_user_id, v_link.partner_user_id)) then
    return 'inactive';
  end if;
  select during into v_w from public.booking_link_windows where link_id = v_link.id and lower(during) = p_start;
  if not found then
    return 'taken';
  end if;
  if not private.booking_window_ok(v_link.owner_user_id, v_link.partner_user_id, v_w) then
    return 'taken';
  end if;

  select workspace_id into v_ws from public.patients where id = v_link.patient_id;
  begin
    insert into public.appointments (workspace_id, kind, owner_user_id, patient_id, starts_at, ends_at,
                                     created_by, title, status, booking_link_id)
    values (v_ws, 'patient', v_link.owner_user_id, v_link.patient_id, lower(v_w), upper(v_w),
            v_link.owner_user_id, v_link.title, 'requested', v_link.id)
    returning id into v_id;
    insert into public.appointment_participants (appointment_id, workspace_id, user_id, role_id, during)
    values (v_id, v_ws, v_link.owner_user_id, private.role_id(v_ws, 'main'), v_w);
    if v_link.partner_user_id is not null then
      insert into public.appointment_participants (appointment_id, workspace_id, user_id, role_id, during)
      values (v_id, v_ws, v_link.partner_user_id, private.role_id(v_ws, 'assistant'), v_w);
    end if;
    perform private.assert_appointment_allowed(v_id, true);
  exception when exclusion_violation or check_violation then
    return 'taken';   -- another request (or appointment) got there first
  end;

  if v_link.course_id is not null then
    insert into public.appointment_courses (user_id, appointment_id, course_id)
    values (v_link.owner_user_id, v_id, v_link.course_id);
  end if;
  update public.booking_links set status = 'requested' where id = v_link.id;
  return 'ok';
end $$;

-- Limits on repeated tries: true = allowed (and counted). At most rateLimit.booking.maxRequests
-- per IP hash within rateLimit.booking.windowMin minutes. Old rows are cleaned on the way.
create function public.public_booking_rate_hit(p_ip_hash text) returns boolean
language plpgsql security definer set search_path = ''
as $$
declare
  v_since timestamptz := now() - make_interval(mins => private.setting_int('rateLimit.booking.windowMin'));
  v_count integer;
begin
  if p_ip_hash is null or p_ip_hash = '' then
    return false;
  end if;
  perform pg_advisory_xact_lock(hashtext('booking_rate_hit:' || p_ip_hash));
  delete from private.booking_rate_hits where at < v_since;
  select count(*) into v_count from private.booking_rate_hits where ip_hash = p_ip_hash and at >= v_since;
  if v_count >= private.setting_int('rateLimit.booking.maxRequests') then
    return false;
  end if;
  insert into private.booking_rate_hits (ip_hash) values (p_ip_hash);
  return true;
end $$;

-- -----------------------------------------------------------------------------
-- 6. Existing readers and 'requested'
-- -----------------------------------------------------------------------------

-- Course review: only appointments that happened (scheduled or done), never waiting ones.
create or replace function private.my_past_appointment_role(p_appointment_id uuid) returns text
language plpgsql stable security definer set search_path = ''
as $$
declare v_role text;
begin
  select r.key into v_role
  from public.appointments a
  join public.appointment_participants p on p.appointment_id = a.id and p.user_id = auth.uid()
  join public.workspace_roles r on r.id = p.role_id
  where a.id = p_appointment_id and a.kind = 'patient' and a.status::text in ('scheduled', 'done')
    and a.ends_at <= now();
  if v_role is null then
    raise exception 'not one of my past appointments' using errcode = 'insufficient_privilege';
  end if;
  return v_role;
end $$;

create or replace function public.my_appointments_to_review()
returns table (appointment_id uuid, starts_at timestamptz, ends_at timestamptz, title text,
               my_role text, patient_id uuid, patient_code text, course_id uuid)
language sql stable security definer set search_path = ''
as $$
  select a.id, a.starts_at, a.ends_at, a.title, r.key, a.patient_id, pt.code, ac.course_id
  from public.appointments a
  join public.appointment_participants p on p.appointment_id = a.id and p.user_id = auth.uid()
  join public.workspace_roles r on r.id = p.role_id
  left join public.patients pt on pt.id = a.patient_id
  left join public.appointment_courses ac on ac.appointment_id = a.id and ac.user_id = auth.uid()
  where private.session_ok()
    and a.kind = 'patient' and a.status::text in ('scheduled', 'done') and a.ends_at <= now()
    and not exists (select 1 from public.log_entries l where l.user_id = auth.uid() and l.appointment_id = a.id)
    and not exists (select 1 from public.skipped_appointments s where s.user_id = auth.uid() and s.appointment_id = a.id)
  order by a.starts_at
$$;

-- Deleting a patient: a waiting request counts as upcoming too.
create or replace function public.delete_my_patient(p_patient_id uuid, p_cancel_upcoming boolean default false) returns void
language plpgsql security definer set search_path = ''
as $$
begin
  perform private.require_member();
  if not exists (
    select 1 from public.patients p
    where p.id = p_patient_id and p.owner_user_id = auth.uid() and private.is_active_member(p.workspace_id)
  ) then
    raise exception 'only the patient''s owner can delete them' using errcode = 'insufficient_privilege';
  end if;
  if exists (
    select 1 from public.appointments a
    where a.patient_id = p_patient_id and a.status in ('scheduled', 'requested') and a.ends_at > now()
      and a.owner_user_id <> auth.uid()
  ) then
    raise exception 'someone else has an upcoming appointment with this patient'
      using errcode = 'object_not_in_prerequisite_state';
  end if;
  if not p_cancel_upcoming and exists (
    select 1 from public.appointments a
    where a.patient_id = p_patient_id and a.status in ('scheduled', 'requested') and a.ends_at > now()
  ) then
    raise exception 'the patient has upcoming appointments' using errcode = 'object_in_use';
  end if;
  delete from public.appointments where patient_id = p_patient_id;   -- participants go too (cascade)
  delete from public.patients where id = p_patient_id;               -- details and booking links go too (cascade)
  insert into public.deleted_patients (patient_id, owner_user_id) values (p_patient_id, auth.uid())
  on conflict (patient_id) do nothing;
end $$;

-- Merging two patients: the merged-away patient's booking links move to the kept one.
create or replace function public.merge_my_patients(p_keep uuid, p_drop uuid) returns void
language plpgsql security definer set search_path = ''
as $$
begin
  perform private.require_member();
  perform private.require_my_two_patients(p_keep, p_drop);
  update public.appointments set patient_id = p_keep where patient_id = p_drop;
  update public.booking_links set patient_id = p_keep where patient_id = p_drop;
  insert into public.patient_not_same (owner_user_id, patient_a, patient_b)
  select auth.uid(), least(p_keep, other), greatest(p_keep, other)
  from (
    select case when patient_a = p_drop then patient_b else patient_a end as other
    from public.patient_not_same
    where p_drop in (patient_a, patient_b) and owner_user_id = auth.uid()
  ) marks
  where other <> p_keep
  on conflict do nothing;
  delete from public.patients where id = p_drop;
  insert into public.deleted_patients (patient_id, owner_user_id) values (p_drop, auth.uid())
  on conflict (patient_id) do nothing;
end $$;

-- Partners: waiting requests count as upcoming (the warning, and who stays in them).
create or replace function public.upcoming_with_partner(p_partner uuid) returns integer
language sql stable security definer set search_path = ''
as $$
  select count(*)::integer
  from public.appointments a
  join public.appointment_participants me on me.appointment_id = a.id and me.user_id = auth.uid()
  join public.appointment_participants them on them.appointment_id = a.id and them.user_id = p_partner
  where private.session_ok() and a.status::text in ('scheduled', 'requested') and a.starts_at > now()
$$;

-- Removing a partner also turns off open links that offer time with them.
create or replace function public.remove_partner(p_partner uuid) returns void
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
    where a.status in ('scheduled', 'requested') and a.starts_at > now()
  loop
    delete from public.appointment_courses where appointment_id = r.id and user_id <> r.owner_user_id;
    delete from public.appointment_participants where appointment_id = r.id and user_id <> r.owner_user_id;
  end loop;

  update public.booking_links set status = 'cancelled'
  where status = 'open' and ((owner_user_id = v_me and partner_user_id = p_partner)
                          or (owner_user_id = p_partner and partner_user_id = v_me));

  update public.availability set visible_to = array_remove(visible_to, p_partner)
  where user_id = v_me and p_partner = any (visible_to);
  update public.availability set visible_to = array_remove(visible_to, v_me)
  where user_id = p_partner and v_me = any (visible_to);

  delete from public.partner_links where user_a = least(v_me, p_partner) and user_b = greatest(v_me, p_partner);
  perform private.write_audit('leave', 'partner', p_partner::text, v_ws);
end $$;

-- -----------------------------------------------------------------------------
-- 7. Who may call what
-- -----------------------------------------------------------------------------
revoke execute on all functions in schema private from public, anon, authenticated;
-- (re-grant what earlier migrations let logged-in users call: the RLS policies use them)
grant execute on function private.session_ok(), private.is_active_member(uuid), private.are_partners(uuid),
  private.is_participant(uuid), private.in_my_appointment_patient(uuid),
  private.shares_appointment_with(uuid), private.shares_workspace_with(uuid)
  to authenticated;

revoke execute on function
  public.booking_window_candidates(date, date, uuid),
  public.create_booking_link(uuid, text, integer, uuid, uuid, date, date, text, text, timestamptz[]),
  public.cancel_booking_link(uuid),
  public.my_booking_links(uuid),
  public.my_booking_requests(),
  public.approve_booking_request(uuid),
  public.decline_booking_request(uuid),
  public.my_booking_addresses(),
  public.public_booking_page(text),
  public.public_request_booking(text, timestamptz),
  public.public_booking_rate_hit(text)
from public, anon, authenticated;

grant execute on function
  public.booking_window_candidates(date, date, uuid),
  public.create_booking_link(uuid, text, integer, uuid, uuid, date, date, text, text, timestamptz[]),
  public.cancel_booking_link(uuid),
  public.my_booking_links(uuid),
  public.my_booking_requests(),
  public.approve_booking_request(uuid),
  public.decline_booking_request(uuid),
  public.my_booking_addresses()
to authenticated;

-- The public page: only the server's admin client.
grant execute on function
  public.public_booking_page(text),
  public.public_request_booking(text, timestamptz),
  public.public_booking_rate_hit(text)
to service_role;
