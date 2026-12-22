-- =============================================================================
-- Studental migration 25 (M2-H, user, 2026-12-21): the Inbox, read / unread like Gmail.
--
-- See the M2-H row in docs/PLAN.md and docs/m2h-contract.md. Two kinds of messages:
--   * Schedule: schedule_notices (migration 21). Its seen_at now means READ (opening a message,
--     not opening the Inbox, sets it; Mark as Unread clears it).
--   * Bookings: booking_request_history (migration 19) becomes the booking messages: a row is
--     made when the patient REQUESTS a time (outcome null = not decided yet), and the decision
--     fills it in. Decline still deletes the appointment; the row stays.
--
-- Both get archived_at (by hand, or by itself inbox.keepDays after the message's last change)
-- and deleted_at (Delete, for me only: hidden at once, removed later). Rows archived or deleted
-- more than inbox.archiveKeepDays ago are removed when the owner reads the Inbox (no cron).
--
-- A booking request still WAITING (not decided, appointment still requested, its time not yet
-- ended) never goes to the archive by itself and can't be archived or deleted (the screen
-- declines it first). Answering a message no longer archives it.
--
-- The red count (and the push badge) = unread messages in the inbox (not archived, not deleted).
--
-- PRIVACY: as before, only patient codes (via patient_id) and the procedure; no names.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 1. Columns
-- -----------------------------------------------------------------------------
alter table public.schedule_notices
  add column archived_at timestamptz,
  add column deleted_at  timestamptz;
comment on column public.schedule_notices.seen_at is 'When I read it (opened the message). Null = unread (bold). Since migration 25.';

alter table public.booking_request_history
  add column created_at  timestamptz,
  add column read_at     timestamptz,
  add column archived_at timestamptz,
  add column deleted_at  timestamptz,
  alter column outcome drop not null,
  alter column decided_at drop not null,
  alter column decided_at drop default;
comment on column public.booking_request_history.outcome is 'Null = not decided yet (waiting, or lapsed / link cancelled: settled when read).';

-- Existing rows: decided requests were in the old archive -> read and archived now.
update public.booking_request_history
set created_at = decided_at, read_at = decided_at, archived_at = decided_at;

-- Answered notices were in the old archive too.
update public.schedule_notices set archived_at = answered_at where outcome is not null;

-- Requests waiting now get their message (unread). created_at unknown before this: now().
insert into public.booking_request_history (workspace_id, owner_user_id, patient_id, link_id, appointment_id,
                                            title, starts_at, ends_at, outcome, decided_at, created_at)
select a.workspace_id, a.owner_user_id, a.patient_id, a.booking_link_id, a.id,
       a.title, a.starts_at, a.ends_at, null, null, now()
from public.appointments a
where a.status::text = 'requested' and a.booking_link_id is not null and a.patient_id is not null
on conflict (appointment_id) do nothing;

alter table public.booking_request_history
  alter column created_at set not null,
  alter column created_at set default now();

-- -----------------------------------------------------------------------------
-- 2. A booking message is made when the request arrives; decisions fill it in
-- -----------------------------------------------------------------------------
create function private.inbox_on_booking_request() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if new.status::text = 'requested' and new.booking_link_id is not null and new.patient_id is not null then
    insert into public.booking_request_history (workspace_id, owner_user_id, patient_id, link_id, appointment_id,
                                                title, starts_at, ends_at, outcome, decided_at)
    values (new.workspace_id, new.owner_user_id, new.patient_id, new.booking_link_id, new.id,
            new.title, new.starts_at, new.ends_at, null, null)
    on conflict (appointment_id) do nothing;
  end if;
  return null;
end $$;
create trigger inbox_on_booking_request after insert on public.appointments
  for each row execute function private.inbox_on_booking_request();
revoke execute on function private.inbox_on_booking_request() from public, anon, authenticated;

-- Records what became of a request, once (as in migration 19): fills in the waiting row, or makes
-- one if there is none (a request older than this migration that was somehow missed). Approve /
-- Decline / a cancel on the calendar are done by the owner, so the message counts as read.
create or replace function private.record_booking_outcome(p_appointment_id uuid, p_outcome text, p_decided_at timestamptz)
returns void
language sql volatile security definer set search_path = ''
as $$
  insert into public.booking_request_history as h (workspace_id, owner_user_id, patient_id, link_id, appointment_id,
                                                   title, starts_at, ends_at, outcome, decided_at, read_at)
  select a.workspace_id, a.owner_user_id, a.patient_id, a.booking_link_id, a.id,
         a.title, a.starts_at, a.ends_at, p_outcome, p_decided_at, now()
  from public.appointments a
  where a.id = p_appointment_id and a.booking_link_id is not null and a.patient_id is not null
  on conflict (appointment_id) do update
    set outcome = excluded.outcome, decided_at = excluded.decided_at, read_at = coalesce(h.read_at, now())
    where h.outcome is null
$$;
revoke execute on function private.record_booking_outcome(uuid, text, timestamptz) from public, anon, authenticated;

-- -----------------------------------------------------------------------------
-- 3. Rules shared by the readers
-- -----------------------------------------------------------------------------

-- A booking message still waiting for Approve / Decline.
create function private.booking_waiting(h public.booking_request_history) returns boolean
language sql stable security definer set search_path = ''
as $$
  select h.outcome is null and exists (
    select 1 from public.appointments a
    where a.id = h.appointment_id and a.status::text = 'requested' and a.ends_at > now())
$$;

-- Unread messages in the inbox, per tab, for one person. A message is in the inbox while not
-- archived, not deleted, and (waiting, or its last change is younger than inbox.keepDays).
create function private.inbox_counts_for(p_user uuid, out schedule integer, out bookings integer)
language sql stable security definer set search_path = ''
as $$
  select
    (select count(*) from public.schedule_notices n
     where n.recipient_id = p_user and n.seen_at is null and n.archived_at is null and n.deleted_at is null
       and greatest(n.created_at, coalesce(n.answered_at, n.created_at))
           > now() - make_interval(days => private.setting_int('inbox.keepDays')))::integer,
    (select count(*) from public.booking_request_history h
     where h.owner_user_id = p_user and h.read_at is null and h.archived_at is null and h.deleted_at is null
       and (private.booking_waiting(h)
            or greatest(h.created_at, coalesce(h.decided_at, h.created_at))
               > now() - make_interval(days => private.setting_int('inbox.keepDays'))))::integer
$$;

-- The push badge (migration 22) = the same unread count.
create or replace function private.inbox_count(p_user uuid) returns integer
language sql stable security definer set search_path = ''
as $$
  select c.schedule + c.bookings from private.inbox_counts_for(p_user) c
$$;

-- Settles my undecided booking messages and archives / removes old messages (both tabs). Run on
-- every read of the Inbox.
create function private.inbox_tidy() returns void
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_me      uuid := auth.uid();
  v_keep    interval := make_interval(days => private.setting_int('inbox.keepDays'));
  v_archive timestamptz := now() - make_interval(days => private.setting_int('inbox.archiveKeepDays'));
begin
  -- Undecided requests that are no longer waiting: time passed -> expired (at its end; news, so
  -- it stays unread if unread); appointment gone or cancelled (the owner cancelled the link) ->
  -- declined, read (the owner did it).
  -- (The appointment's own end counts while it is still there: it may have been moved.)
  update public.booking_request_history h
  set outcome = case when e.ends_at <= now() then 'expired' else 'declined' end,
      decided_at = case when e.ends_at <= now() then e.ends_at else now() end,
      read_at = case when e.ends_at <= now() then h.read_at else coalesce(h.read_at, now()) end
  from (select h2.id, coalesce((select a.ends_at from public.appointments a
                                where a.id = h2.appointment_id and a.status::text = 'requested'), h2.ends_at) as ends_at
        from public.booking_request_history h2
        where h2.owner_user_id = v_me and h2.outcome is null and not private.booking_waiting(h2)) e
  where h.id = e.id;

  -- Last change older than inbox.keepDays -> the archive (dated when it got there).
  update public.schedule_notices n
  set archived_at = greatest(n.created_at, coalesce(n.answered_at, n.created_at)) + v_keep
  where n.recipient_id = v_me and n.archived_at is null
    and greatest(n.created_at, coalesce(n.answered_at, n.created_at)) + v_keep <= now();
  update public.booking_request_history h
  set archived_at = greatest(h.created_at, h.decided_at) + v_keep
  where h.owner_user_id = v_me and h.archived_at is null and h.outcome is not null
    and greatest(h.created_at, h.decided_at) + v_keep <= now();

  -- Archived or deleted longer than inbox.archiveKeepDays ago -> removed (anyone's: cheap).
  delete from public.schedule_notices
  where archived_at < v_archive or deleted_at < v_archive;
  delete from public.booking_request_history
  where archived_at < v_archive or deleted_at < v_archive;
end $$;

-- -----------------------------------------------------------------------------
-- 4. Reading
-- -----------------------------------------------------------------------------

-- My Schedule messages (inbox + archive), newest first. Deleted ones are left out.
create function public.my_inbox_notices()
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
         n.kind = 'change' and (n.outcome is null or n.outcome = 'not_now')
           and not isempty(private.open_same_target(n.actor_id, n.opened)),
         case when n.outcome is null and n.kind = 'change' then private.removal_choice(n.actor_id, n.removed) end,
         n.kind
  from public.schedule_notices n
  left join public.profiles p on p.user_id = n.actor_id
  where n.recipient_id = auth.uid() and n.deleted_at is null
  order by n.created_at desc;
end $$;

-- My Bookings messages (inbox + archive), newest first. Deleted ones are left out. While waiting,
-- also everything Approve / Decline needs (as my_booking_requests).
create function public.my_inbox_bookings()
returns table (
  id uuid, appointment_id uuid, patient_id uuid, patient_code text, title text,
  starts_at timestamptz, ends_at timestamptz, outcome text, decided_at timestamptz, created_at timestamptz,
  read boolean, archived boolean, waiting boolean,
  link_id uuid, token text, partner_id uuid, address text
)
language plpgsql security definer set search_path = ''
as $$
begin
  if not private.session_ok() then
    return;
  end if;
  perform private.inbox_tidy();
  return query
  select h.id, h.appointment_id, h.patient_id, pt.code, h.title, h.starts_at, h.ends_at,
         h.outcome, h.decided_at, h.created_at,
         h.read_at is not null, h.archived_at is not null, w.waiting,
         case when w.waiting then l.id end,
         case when w.waiting then l.token end,
         case when w.waiting then
           (select ap.user_id from public.appointment_participants ap
            where ap.appointment_id = h.appointment_id and ap.user_id <> h.owner_user_id and ap.is_active limit 1)
         end,
         case when w.waiting then l.address end
  from public.booking_request_history h
  join public.patients pt on pt.id = h.patient_id
  left join public.booking_links l on l.id = h.link_id
  cross join lateral (select private.booking_waiting(h) as waiting) w
  where h.owner_user_id = auth.uid() and h.deleted_at is null
  order by h.created_at desc;
end $$;

-- The unread counts (the layout reads this on every page: no writes).
create function public.inbox_counts(out schedule integer, out bookings integer)
language sql stable security definer set search_path = ''
as $$
  select c.schedule, c.bookings from private.inbox_counts_for(auth.uid()) c where private.session_ok()
$$;

-- -----------------------------------------------------------------------------
-- 5. Read / unread, archive, delete
-- -----------------------------------------------------------------------------

-- Raises unless p_box is a tab.
create function private.inbox_box(p_box text) returns text
language plpgsql immutable set search_path = ''
as $$
begin
  if p_box not in ('schedule', 'bookings') then
    raise exception 'unknown inbox tab' using errcode = 'invalid_parameter_value';
  end if;
  return p_box;
end $$;

create function public.mark_message_read(p_box text, p_id uuid, p_read boolean) returns void
language plpgsql security definer set search_path = ''
as $$
begin
  perform private.require_member();
  if private.inbox_box(p_box) = 'schedule' then
    update public.schedule_notices set seen_at = case when p_read then coalesce(seen_at, now()) end
    where id = p_id and recipient_id = auth.uid() and deleted_at is null;
  else
    update public.booking_request_history set read_at = case when p_read then coalesce(read_at, now()) end
    where id = p_id and owner_user_id = auth.uid() and deleted_at is null;
  end if;
  if not found then
    raise exception 'not a message of yours' using errcode = 'insufficient_privilege';
  end if;
end $$;

-- Refuses a waiting booking request (decide it first).
create function private.require_not_waiting(p_id uuid) returns void
language plpgsql stable security definer set search_path = ''
as $$
begin
  if exists (select 1 from public.booking_request_history h
             where h.id = p_id and h.owner_user_id = auth.uid() and private.booking_waiting(h)) then
    raise exception 'this booking request is still waiting' using errcode = 'object_not_in_prerequisite_state';
  end if;
end $$;

create function public.archive_message(p_box text, p_id uuid) returns void
language plpgsql security definer set search_path = ''
as $$
begin
  perform private.require_member();
  if private.inbox_box(p_box) = 'schedule' then
    update public.schedule_notices set archived_at = coalesce(archived_at, now())
    where id = p_id and recipient_id = auth.uid() and deleted_at is null;
  else
    perform private.require_not_waiting(p_id);
    update public.booking_request_history set archived_at = coalesce(archived_at, now())
    where id = p_id and owner_user_id = auth.uid() and deleted_at is null;
  end if;
  if not found then
    raise exception 'not a message of yours' using errcode = 'insufficient_privilege';
  end if;
end $$;

-- Delete, for me only: hidden at once; the row stays until inbox.archiveKeepDays (a decision
-- sent twice from a device's offline queue still finds it, migration 20).
create function public.delete_message(p_box text, p_id uuid) returns void
language plpgsql security definer set search_path = ''
as $$
begin
  perform private.require_member();
  if private.inbox_box(p_box) = 'schedule' then
    update public.schedule_notices set deleted_at = coalesce(deleted_at, now())
    where id = p_id and recipient_id = auth.uid();
  else
    perform private.require_not_waiting(p_id);
    update public.booking_request_history set deleted_at = coalesce(deleted_at, now())
    where id = p_id and owner_user_id = auth.uid();
  end if;
  if not found then
    raise exception 'not a message of yours' using errcode = 'insufficient_privilege';
  end if;
end $$;

-- -----------------------------------------------------------------------------
-- 6. Gone: the old readers (replaced by the ones above)
-- -----------------------------------------------------------------------------
drop function public.my_schedule_notices();
drop function public.schedule_notice_count();
drop function public.mark_notices_seen();
drop function public.my_past_booking_requests();

-- -----------------------------------------------------------------------------
-- 7. Who may call what
-- -----------------------------------------------------------------------------
revoke execute on function
  private.booking_waiting(public.booking_request_history),
  private.inbox_counts_for(uuid),
  private.inbox_tidy(),
  private.inbox_box(text),
  private.require_not_waiting(uuid),
  public.my_inbox_notices(),
  public.my_inbox_bookings(),
  public.inbox_counts(),
  public.mark_message_read(text, uuid, boolean),
  public.archive_message(text, uuid),
  public.delete_message(text, uuid)
from public, anon, authenticated;

grant execute on function
  public.my_inbox_notices(),
  public.my_inbox_bookings(),
  public.inbox_counts(),
  public.mark_message_read(text, uuid, boolean),
  public.archive_message(text, uuid),
  public.delete_message(text, uuid)
to authenticated;
