-- =============================================================================
-- Studental migration 19 (M2-F2, user, 2026-12-16): past booking requests.
--
-- The Booking Requests inbox shows, under the waiting ones, what became of earlier requests:
-- Approved, Declined or Expired. See the M2-F2 row in docs/PLAN.md and
-- docs/past-requests-contract.md.
--
--   * booking_request_history: one row per request (unique appointment_id), written only by
--     the functions here. No foreign key to the appointment: Decline deletes it.
--   * Approve -> 'approved'. Decline, or a waiting request cancelled on the calendar ->
--     'declined'. A waiting request whose end has passed -> 'expired', recorded lazily when
--     the owner reads her past requests (decided_at = the requested end).
--   * Rows older than booking.pastKeepDays are removed on every read (no cron job).
--   * Deleting a patient removes their rows (cascade); merging two patients moves them.
--
-- PRIVACY: like the appointments, only the patient code (via patient_id) and the procedure.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 1. The table
-- -----------------------------------------------------------------------------
create table public.booking_request_history (
  id             uuid primary key default gen_random_uuid(),
  workspace_id   uuid not null references public.workspaces (id) on delete cascade,
  owner_user_id  uuid not null references auth.users (id) on delete cascade,
  patient_id     uuid not null references public.patients (id) on delete cascade,
  link_id        uuid references public.booking_links (id) on delete set null,
  appointment_id uuid not null unique,
  title          text not null,
  starts_at      timestamptz not null,
  ends_at        timestamptz not null,
  outcome        text not null check (outcome in ('approved', 'declined', 'expired')),
  decided_at     timestamptz not null default now()
);
create index booking_request_history_owner on public.booking_request_history (owner_user_id, decided_at desc);
create index booking_request_history_decided on public.booking_request_history (decided_at);

-- The owner reads her own rows; every write goes through the functions below.
alter table public.booking_request_history enable row level security;
revoke all on public.booking_request_history from public, anon, authenticated;
grant select on public.booking_request_history to authenticated;
create policy booking_request_history_mine on public.booking_request_history for select to authenticated
  using (private.session_ok() and owner_user_id = auth.uid());

-- -----------------------------------------------------------------------------
-- 2. Recording
-- -----------------------------------------------------------------------------

-- Records what became of a booking request (an appointment made through a link). Once per
-- request: a second outcome for the same appointment is ignored.
create function private.record_booking_outcome(p_appointment_id uuid, p_outcome text, p_decided_at timestamptz)
returns void
language sql volatile security definer set search_path = ''
as $$
  insert into public.booking_request_history (workspace_id, owner_user_id, patient_id, link_id, appointment_id,
                                              title, starts_at, ends_at, outcome, decided_at)
  select a.workspace_id, a.owner_user_id, a.patient_id, a.booking_link_id, a.id,
         a.title, a.starts_at, a.ends_at, p_outcome, p_decided_at
  from public.appointments a
  where a.id = p_appointment_id and a.booking_link_id is not null and a.patient_id is not null
  on conflict (appointment_id) do nothing
$$;

-- Approve (as in migration 17) + an 'approved' row.
create or replace function public.approve_booking_request(p_appointment_id uuid)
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
  perform private.record_booking_outcome(p_appointment_id, 'approved', now());
  return query select v.patient_id, v.starts_at, v.ends_at, v.address, v.token;
end $$;

-- Decline (as in migration 17) + a 'declined' row, written before the appointment goes.
create or replace function public.decline_booking_request(p_appointment_id uuid)
returns table (patient_id uuid, starts_at timestamptz, ends_at timestamptz, address text, token text)
language plpgsql security definer set search_path = ''
as $$
#variable_conflict use_column
declare v record;
begin
  select * into v from private.my_waiting_request(p_appointment_id);
  perform private.record_booking_outcome(p_appointment_id, 'declined', now());
  delete from public.appointments where id = p_appointment_id;
  update public.booking_links set status = 'open' where id = v.link_id;
  return query select v.patient_id, v.starts_at, v.ends_at, v.address, v.token;
end $$;

-- A link follows its appointment (as in migration 17); a waiting request cancelled on the
-- calendar counts as Declined.
create or replace function private.booking_link_follows_appointment() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if new.booking_link_id is not null and new.status = 'cancelled' and old.status <> 'cancelled' then
    update public.booking_links
    set status = case when old.status = 'requested' then 'open' else 'cancelled' end
    where id = new.booking_link_id and status in ('requested', 'booked');
    if old.status = 'requested' then
      perform private.record_booking_outcome(new.id, 'declined', now());
    end if;
  end if;
  return new;
end $$;

-- Merging two patients (as in migration 17): the merged-away patient's past requests move to
-- the kept one instead of being removed with it.
create or replace function public.merge_my_patients(p_keep uuid, p_drop uuid) returns void
language plpgsql security definer set search_path = ''
as $$
begin
  perform private.require_member();
  perform private.require_my_two_patients(p_keep, p_drop);
  update public.appointments set patient_id = p_keep where patient_id = p_drop;
  update public.booking_links set patient_id = p_keep where patient_id = p_drop;
  update public.booking_request_history set patient_id = p_keep where patient_id = p_drop;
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

-- -----------------------------------------------------------------------------
-- 3. Reading
-- -----------------------------------------------------------------------------

-- My past requests (I am the main), newest decision first. On the way: my lapsed waiting
-- requests are recorded as 'expired' (the appointment itself stays as it is), and everyone's
-- rows older than booking.pastKeepDays are removed.
create function public.my_past_booking_requests()
returns table (id uuid, patient_id uuid, patient_code text, title text, starts_at timestamptz,
               ends_at timestamptz, outcome text, decided_at timestamptz)
language plpgsql volatile security definer set search_path = ''
as $$
#variable_conflict use_column
declare
  v_me     uuid := auth.uid();
  v_cutoff timestamptz := now() - make_interval(days => private.setting_int('booking.pastKeepDays'));
begin
  if not private.session_ok() then
    return;
  end if;

  -- Lapsed waiting requests -> 'expired' (only those still within the keep time).
  insert into public.booking_request_history (workspace_id, owner_user_id, patient_id, link_id, appointment_id,
                                              title, starts_at, ends_at, outcome, decided_at)
  select a.workspace_id, a.owner_user_id, a.patient_id, a.booking_link_id, a.id,
         a.title, a.starts_at, a.ends_at, 'expired', a.ends_at
  from public.appointments a
  where a.owner_user_id = v_me and a.status = 'requested' and a.booking_link_id is not null
    and a.patient_id is not null and a.ends_at <= now() and a.ends_at >= v_cutoff
  on conflict (appointment_id) do nothing;

  delete from public.booking_request_history where decided_at < v_cutoff;

  return query
    select h.id, h.patient_id, pt.code, h.title, h.starts_at, h.ends_at, h.outcome, h.decided_at
    from public.booking_request_history h
    join public.patients pt on pt.id = h.patient_id
    where h.owner_user_id = v_me
    order by h.decided_at desc, h.starts_at desc;
end $$;

-- -----------------------------------------------------------------------------
-- 4. Who may call what
-- -----------------------------------------------------------------------------
revoke execute on function private.record_booking_outcome(uuid, text, timestamptz) from public, anon, authenticated;

revoke execute on function public.my_past_booking_requests() from public, anon, authenticated;
grant execute on function public.my_past_booking_requests() to authenticated;
