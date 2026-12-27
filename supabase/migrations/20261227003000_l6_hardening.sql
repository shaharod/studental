-- =============================================================================
-- L6 fixes (security review, docs/security-review.md §12): small hardening.
--
--   1. M2: email_rate_hit(): a limit on emails strangers can make the app send (Forgot Password,
--      sign-up). Counted per visitor address AND per email address; both arrive as keyed hashes
--      (the server's secret), never as the address itself. Only the server's admin client calls it.
--   2. L1: push addresses must belong to a real push service (setting push.allowedHosts), so a
--      user can't register their own server as "a device" and have ours POST to it.
--   3. L3: delete_my_account(p_user_id) is for the server only: the app checks the password first
--      and writes the audit row; nobody can call it directly with their own login token.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 1. Email limits
-- -----------------------------------------------------------------------------
create table private.email_rate_hits (
  kind     text not null check (kind in ('ip', 'email')),
  key_hash text not null,
  at       timestamptz not null default now()
);
create index email_rate_hits_key on private.email_rate_hits (kind, key_hash, at);
create index email_rate_hits_at on private.email_rate_hits (at);
alter table private.email_rate_hits enable row level security;   -- no policies: only the function
revoke all on private.email_rate_hits from public, anon, authenticated;

-- One email about to be sent. True = allowed (and counted); false = too many lately for this
-- visitor or for this email address (nothing counted, nothing sent). p_ip_hash null = count only
-- the email address (the server passes null only off Vercel, where every request comes from the Mac).
create function public.email_rate_hit(p_ip_hash text, p_email_hash text) returns boolean
language plpgsql security definer set search_path = ''
as $$
declare
  v_since timestamptz := now() - make_interval(mins => private.setting_int('rateLimit.email.windowMin'));
begin
  if coalesce(p_email_hash, '') = '' or p_ip_hash = '' then
    return false;
  end if;
  if p_ip_hash is not null then
    perform pg_advisory_xact_lock(hashtext('email_rate_hit:' || p_ip_hash));
  end if;
  perform pg_advisory_xact_lock(hashtext('email_rate_hit:' || p_email_hash));
  delete from private.email_rate_hits where at < v_since;
  if (p_ip_hash is not null and
      (select count(*) from private.email_rate_hits where kind = 'ip' and key_hash = p_ip_hash and at >= v_since)
        >= private.setting_int('rateLimit.email.perIpMax'))
     or (select count(*) from private.email_rate_hits where kind = 'email' and key_hash = p_email_hash and at >= v_since)
       >= private.setting_int('rateLimit.email.perEmailMax') then
    return false;
  end if;
  insert into private.email_rate_hits (kind, key_hash) values ('email', p_email_hash);
  if p_ip_hash is not null then
    insert into private.email_rate_hits (kind, key_hash) values ('ip', p_ip_hash);
  end if;
  return true;
end $$;

revoke execute on function public.email_rate_hit(text, text) from public, anon, authenticated;
grant execute on function public.email_rate_hit(text, text) to service_role;

-- -----------------------------------------------------------------------------
-- 2. Push addresses only at real push services
-- -----------------------------------------------------------------------------
-- The address's host must be one of push.allowedHosts (comma separated) or end in "." + one.
create function private.push_host_allowed(p_endpoint text) returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1
    from unnest(string_to_array(private.setting_text('push.allowedHosts'), ',')) as h(host),
         lateral (select lower(substring(p_endpoint from '^https://([^/:?#]+)')) as got) g
    where g.got is not null
      and (g.got = trim(h.host) or g.got like '%.' || trim(h.host))
  )
$$;
revoke execute on function private.push_host_allowed(text) from public, anon, authenticated;

create or replace function public.save_push_subscription(p_endpoint text, p_p256dh text, p_auth text) returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_me uuid := auth.uid();
begin
  if v_me is null or not private.session_ok() then
    raise exception 'not logged in' using errcode = 'insufficient_privilege';
  end if;
  if not private.push_host_allowed(p_endpoint) then
    raise exception 'not a push service address' using errcode = 'invalid_parameter_value';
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

-- Devices saved before this check that point elsewhere stop getting anything.
delete from public.push_subscriptions where not private.push_host_allowed(endpoint);

-- -----------------------------------------------------------------------------
-- 3. Delete My Account: server only
-- -----------------------------------------------------------------------------
drop function public.delete_my_account();

-- Same steps as migration 28, for the user the server names (after it checked the password).
create function public.delete_my_account(p_user_id uuid) returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_me    uuid := p_user_id;
  v_email text;
begin
  select lower(coalesce(email, '')) into v_email from auth.users where id = v_me;
  if not found then
    raise exception 'no such user' using errcode = 'no_data_found';
  end if;

  delete from public.appointment_courses ac
  using public.appointments a
  where ac.appointment_id = a.id and ac.user_id = v_me and a.owner_user_id <> v_me
    and a.status in ('scheduled', 'requested') and a.ends_at > now();
  delete from public.appointment_participants p
  using public.appointments a
  where p.appointment_id = a.id and p.user_id = v_me and a.owner_user_id <> v_me
    and a.status in ('scheduled', 'requested') and a.ends_at > now();

  update public.booking_links set status = 'cancelled'
  where status = 'open' and partner_user_id = v_me;

  update public.availability set visible_to = array_remove(visible_to, v_me)
  where v_me = any (visible_to);
  update public.week_template_rows set visible_to = array_remove(visible_to, v_me)
  where v_me = any (visible_to);
  update public.calendar_show
  set hidden_shared = array_remove(hidden_shared, v_me), hidden_with = array_remove(hidden_with, v_me)
  where v_me = any (hidden_shared) or v_me = any (hidden_with);

  delete from public.appointments
  where owner_user_id = v_me
     or patient_id in (select id from public.patients where owner_user_id = v_me);
  delete from public.patients where owner_user_id = v_me;
  delete from public.workspaces where owner_user_id = v_me;

  if v_email <> '' then
    delete from private.auth_attempts where email_hash = private.email_hash(v_email);
  end if;
end $$;

revoke execute on function public.delete_my_account(uuid) from public, anon, authenticated;
grant execute on function public.delete_my_account(uuid) to service_role;
