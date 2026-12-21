-- =============================================================================
-- Studental migration 22 (N1, 2026-12-21): push notifications + app badge.
--
--  - push_subscriptions: one row per DEVICE with notifications on (the browser's push address and
--    its two keys), tied to the person logged in there. Users see only their own rows; every write
--    goes through the functions below.
--  - private.push_queue: what still has to be sent. Filled by triggers, so every way of creating
--    something for the Inbox is covered: a new booking request (to the link's owner) and a new
--    schedule notice (to its recipient). Only for people with at least one device on.
--    The server's admin client takes a batch (push_take), sends, and reports back (push_done).
--  - The notification text is written by the server from times and the partner's first name only:
--    nothing here hands it a patient name, phone, code or procedure.
-- =============================================================================

create table public.push_subscriptions (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null references auth.users (id) on delete cascade,
  endpoint     text not null unique check (endpoint like 'https://%' and length(endpoint) <= 2000),
  p256dh       text not null check (length(p256dh) between 1 and 200),
  auth         text not null check (length(auth) between 1 and 100),
  created_at   timestamptz not null default now(),
  last_seen_at timestamptz not null default now()
);
create index push_subscriptions_user on public.push_subscriptions (user_id, last_seen_at);

alter table public.push_subscriptions enable row level security;
create policy push_subscriptions_own on public.push_subscriptions
  for select to authenticated using (user_id = auth.uid());
revoke all on public.push_subscriptions from anon, authenticated;
grant select on public.push_subscriptions to authenticated;

create table private.push_queue (
  id         bigint generated always as identity primary key,
  user_id    uuid not null references auth.users (id) on delete cascade,
  kind       text not null check (kind in ('booking_request', 'schedule_notice')),
  source_id  uuid not null,
  created_at timestamptz not null default now(),
  -- A sender took it (another sender skips it for a minute) / how often sending failed / done.
  claimed_at timestamptz,
  tries      integer not null default 0,
  sent_at    timestamptz,
  unique (kind, source_id, user_id)
);
create index push_queue_waiting on private.push_queue (created_at) where sent_at is null;
alter table private.push_queue enable row level security;   -- no policies: only the functions below
revoke all on private.push_queue from public, anon, authenticated;

-- --- turning it on and off (the logged-in user, for this device) ----------------------------------

-- Save this device's subscription for me. The same endpoint again refreshes it; an endpoint that
-- belonged to someone else (another person logged in on this device before) moves to me.
-- Beyond push.maxDevicesPerUser, my least recently seen devices are dropped.
create function public.save_push_subscription(p_endpoint text, p_p256dh text, p_auth text) returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_me uuid := auth.uid();
begin
  if v_me is null or not private.session_ok() then
    raise exception 'not logged in' using errcode = 'insufficient_privilege';
  end if;
  insert into public.push_subscriptions (user_id, endpoint, p256dh, auth)
  values (v_me, p_endpoint, p_p256dh, p_auth)
  on conflict (endpoint) do update
    set user_id = v_me, p256dh = excluded.p256dh, auth = excluded.auth, last_seen_at = now(),
        created_at = case when public.push_subscriptions.user_id = v_me
                          then public.push_subscriptions.created_at else now() end;
  delete from public.push_subscriptions
  where id in (
    select id from public.push_subscriptions where user_id = v_me
    order by last_seen_at desc, created_at desc
    offset private.setting_int('push.maxDevicesPerUser')
  );
end $$;

-- Turn it off for this device (only my own row; an unknown endpoint is fine).
create function public.delete_push_subscription(p_endpoint text) returns void
language sql security definer set search_path = ''
as $$
  delete from public.push_subscriptions where endpoint = p_endpoint and user_id = auth.uid()
$$;

-- Log out everywhere: every device of mine stops getting notifications.
create function public.delete_my_push_subscriptions() returns void
language sql security definer set search_path = ''
as $$
  delete from public.push_subscriptions where user_id = auth.uid()
$$;

-- Is this endpoint on for me?
create function public.has_push_subscription(p_endpoint text) returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (select 1 from public.push_subscriptions
                 where endpoint = p_endpoint and user_id = auth.uid() and private.session_ok())
$$;

-- The browser replaced a subscription (the service worker's "pushsubscriptionchange"): drop the old
-- one if it was mine, save the new one.
create function public.renew_push_subscription(p_old_endpoint text, p_endpoint text, p_p256dh text, p_auth text)
returns void
language plpgsql security definer set search_path = ''
as $$
begin
  if p_old_endpoint is not null and p_old_endpoint <> p_endpoint then
    delete from public.push_subscriptions where endpoint = p_old_endpoint and user_id = auth.uid();
  end if;
  perform public.save_push_subscription(p_endpoint, p_p256dh, p_auth);
end $$;

-- --- filling the queue ---------------------------------------------------------------------------

create function private.push_enqueue(p_user uuid, p_kind text, p_source uuid) returns void
language sql security definer set search_path = ''
as $$
  insert into private.push_queue (user_id, kind, source_id)
  select p_user, p_kind, p_source
  where exists (select 1 from public.push_subscriptions s where s.user_id = p_user)
  on conflict (kind, source_id, user_id) do nothing
$$;

-- A patient requested a time through a booking link: tell the link's owner (who decides).
create function private.push_on_booking_request() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if new.status::text = 'requested' and new.booking_link_id is not null then
    perform private.push_enqueue(new.owner_user_id, 'booking_request', new.id);
  end if;
  return null;
end $$;
create trigger push_on_booking_request after insert on public.appointments
  for each row execute function private.push_on_booking_request();

-- A partner's change to shared slots made a notice for me. (One notice per action: later steps of
-- the same action update the same row, so the sender reads its final state.)
create function private.push_on_schedule_notice() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  perform private.push_enqueue(new.recipient_id, 'schedule_notice', new.id);
  return null;
end $$;
create trigger push_on_schedule_notice after insert on public.schedule_notices
  for each row execute function private.push_on_schedule_notice();

-- --- sending (the server's admin client only) ----------------------------------------------------

-- The Inbox's red count for one person: waiting booking requests + unseen, unanswered notices
-- (the same rules as my_booking_requests and schedule_notice_count).
create function private.inbox_count(p_user uuid) returns integer
language sql stable security definer set search_path = ''
as $$
  select (select count(*) from public.appointments a
          where a.owner_user_id = p_user and a.booking_link_id is not null
            and a.status::text = 'requested' and a.ends_at > now())::integer
       + (select count(*) from public.schedule_notices n
          where n.recipient_id = p_user and n.seen_at is null and n.outcome is null)::integer
$$;

-- Take up to p_limit waiting notifications (claimed for a minute, so two senders never send the
-- same one), with everything the text needs and each person's Inbox count and devices.
-- Old and given-up rows are removed on the way. Rows whose subject is gone or already handled
-- (request decided, notice answered, nothing left in it) come back with skip = true.
create function public.push_take(p_limit integer)
returns table (
  queue_id bigint, user_id uuid, kind text, skip boolean,
  starts_at timestamptz,                       -- booking_request
  notice_kind text, actor_name text,           -- schedule_notice
  opened jsonb, removed jsonb,
  badge integer, devices jsonb                 -- [{ endpoint, p256dh, auth }]
)
language plpgsql security definer set search_path = ''
as $$
begin
  delete from private.push_queue q
  where q.created_at < now() - make_interval(hours => private.setting_int('push.queueKeepHours'))
     or q.tries >= private.setting_int('push.maxTries');

  return query
  with picked as (
    select q.id from private.push_queue q
    where q.sent_at is null and (q.claimed_at is null or q.claimed_at < now() - interval '1 minute')
    order by q.created_at
    limit greatest(p_limit, 0)
    for update skip locked
  ), claimed as (
    update private.push_queue q set claimed_at = now()
    from picked where q.id = picked.id
    returning q.*
  )
  select c.id, c.user_id, c.kind,
         case c.kind
           when 'booking_request' then a.id is null or a.status::text <> 'requested' or a.ends_at <= now()
           else n.id is null or n.outcome is not null or (isempty(n.opened) and isempty(n.removed))
         end,
         a.starts_at,
         n.kind, p.first_name,
         case when n.id is null then null else private.spans_json(n.opened) end,
         case when n.id is null then null else private.spans_json(n.removed) end,
         private.inbox_count(c.user_id),
         coalesce((select jsonb_agg(jsonb_build_object('endpoint', s.endpoint, 'p256dh', s.p256dh, 'auth', s.auth))
                   from public.push_subscriptions s where s.user_id = c.user_id), '[]'::jsonb)
  from claimed c
  left join public.appointments a on c.kind = 'booking_request' and a.id = c.source_id
  left join public.schedule_notices n on c.kind = 'schedule_notice' and n.id = c.source_id
  left join public.profiles p on p.user_id = n.actor_id
  order by c.created_at;
end $$;

-- Report back: sent (or skipped) rows are done; failed rows count a try and wait for the next send;
-- devices the push service says are gone (404/410) are removed.
create function public.push_done(p_sent bigint[], p_failed bigint[], p_dead_endpoints text[]) returns void
language plpgsql security definer set search_path = ''
as $$
begin
  update private.push_queue set sent_at = now() where id = any(coalesce(p_sent, '{}'));
  update private.push_queue set tries = tries + 1, claimed_at = null where id = any(coalesce(p_failed, '{}'));
  delete from public.push_subscriptions where endpoint = any(coalesce(p_dead_endpoints, '{}'));
  -- Done rows aren't needed any more.
  delete from private.push_queue where sent_at is not null;
end $$;

-- --- who may call what ---------------------------------------------------------------------------

revoke execute on function
  public.save_push_subscription(text, text, text),
  public.delete_push_subscription(text),
  public.delete_my_push_subscriptions(),
  public.has_push_subscription(text),
  public.renew_push_subscription(text, text, text, text),
  public.push_take(integer),
  public.push_done(bigint[], bigint[], text[])
from public, anon, authenticated;

grant execute on function
  public.save_push_subscription(text, text, text),
  public.delete_push_subscription(text),
  public.delete_my_push_subscriptions(),
  public.has_push_subscription(text),
  public.renew_push_subscription(text, text, text, text)
to authenticated;

grant execute on function
  public.push_take(integer),
  public.push_done(bigint[], bigint[], text[])
to service_role;
