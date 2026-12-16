-- =============================================================================
-- Studental migration 20 (O2, user, 2026-12-16): offline changes that send later.
--
-- A change made offline waits on the device and is sent when the connection is back. If the
-- first send reached the server but its answer was lost, the device sends it AGAIN. These
-- changes make that second send harmless (see docs/o2-contract.md):
--
--   * log_entries: the device makes the entry's id, so the same entry can't be logged twice
--     (the server action treats "already there and mine" as saved).
--   * approve / decline: deciding a request that I already decided the SAME way returns the
--     same answer again (read from booking_request_history, migration 19) instead of an
--     error. Deciding it the OTHER way says so clearly ("already approved" / "already declined").
-- =============================================================================

-- 1. The device may choose a log entry's id (only on insert; never changed after).
grant insert (id) on public.log_entries to authenticated;

-- 2. An earlier decision of mine on this request, or nothing.
create function private.my_earlier_decision(p_appointment_id uuid)
returns table (outcome text, patient_id uuid, starts_at timestamptz, ends_at timestamptz, address text, token text)
language sql stable security definer set search_path = ''
as $$
  select h.outcome, h.patient_id, h.starts_at, h.ends_at, l.address, l.token
  from public.booking_request_history h
  left join public.booking_links l on l.id = h.link_id
  where h.appointment_id = p_appointment_id and h.owner_user_id = auth.uid()
    and h.outcome in ('approved', 'declined')
$$;

-- Approve (as in migration 19); a resend of an approve returns the same answer.
create or replace function public.approve_booking_request(p_appointment_id uuid)
returns table (patient_id uuid, starts_at timestamptz, ends_at timestamptz, address text, token text)
language plpgsql security definer set search_path = ''
as $$
#variable_conflict use_column
declare v record; d record;
begin
  perform private.require_member();
  select * into d from private.my_earlier_decision(p_appointment_id);
  if found then
    if d.outcome = 'approved' then
      return query select d.patient_id, d.starts_at, d.ends_at, d.address, d.token;
      return;
    end if;
    raise exception 'this booking request was already declined' using errcode = 'object_not_in_prerequisite_state';
  end if;
  select * into v from private.my_waiting_request(p_appointment_id);
  if v.ends_at <= now() then
    raise exception 'this booking request has lapsed' using errcode = 'object_not_in_prerequisite_state';
  end if;
  update public.appointments set status = 'scheduled' where id = p_appointment_id;
  update public.booking_links set status = 'booked' where id = v.link_id;
  perform private.record_booking_outcome(p_appointment_id, 'approved', now());
  return query select v.patient_id, v.starts_at, v.ends_at, v.address, v.token;
end $$;

-- Decline (as in migration 19); a resend of a decline returns the same answer.
create or replace function public.decline_booking_request(p_appointment_id uuid)
returns table (patient_id uuid, starts_at timestamptz, ends_at timestamptz, address text, token text)
language plpgsql security definer set search_path = ''
as $$
#variable_conflict use_column
declare v record; d record;
begin
  perform private.require_member();
  select * into d from private.my_earlier_decision(p_appointment_id);
  if found then
    if d.outcome = 'declined' then
      return query select d.patient_id, d.starts_at, d.ends_at, d.address, d.token;
      return;
    end if;
    raise exception 'this booking request was already approved' using errcode = 'object_not_in_prerequisite_state';
  end if;
  select * into v from private.my_waiting_request(p_appointment_id);
  perform private.record_booking_outcome(p_appointment_id, 'declined', now());
  delete from public.appointments where id = p_appointment_id;
  update public.booking_links set status = 'open' where id = v.link_id;
  return query select v.patient_id, v.starts_at, v.ends_at, v.address, v.token;
end $$;

revoke all on function private.my_earlier_decision(uuid) from public, anon, authenticated;
