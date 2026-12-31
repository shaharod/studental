-- =============================================================================
-- Migration 44: account emails (fixes 2026-12-31, user's decisions in DECISIONS.md)
--
--   1. Forgot Password emails get their own count per email address (rateLimit.email.resetPerEmailMax),
--      apart from sign-up emails (perEmailMax). The per-visitor-address count stays shared.
--   2. account_exists(): Forgot Password says on the page when no account belongs to the email
--      (user's choice: clarity over hiding which emails have accounts). Server only (service role).
-- =============================================================================

alter table private.email_rate_hits drop constraint email_rate_hits_kind_check;
alter table private.email_rate_hits add constraint email_rate_hits_kind_check check (kind in ('ip', 'email', 'reset'));

drop function public.email_rate_hit(text, text);

-- One email about to be sent. p_purpose 'signup' (the default, so older app code still works) (counted as kind 'email', limit perEmailMax) or
-- 'reset' (kind 'reset', limit resetPerEmailMax). True = allowed (and counted); false = too many lately
-- for this visitor or for this email address (nothing counted, nothing sent). p_ip_hash null = count
-- only the email address (the server passes null only off Vercel, where every request comes from the Mac).
create function public.email_rate_hit(p_ip_hash text, p_email_hash text, p_purpose text default 'signup') returns boolean
language plpgsql security definer set search_path = ''
as $$
declare
  v_since timestamptz := now() - make_interval(mins => private.setting_int('rateLimit.email.windowMin'));
  v_kind  text;
  v_max   integer;
begin
  if coalesce(p_email_hash, '') = '' or p_ip_hash = '' then
    return false;
  end if;
  if p_purpose = 'signup' then
    v_kind := 'email';
    v_max := private.setting_int('rateLimit.email.perEmailMax');
  elsif p_purpose = 'reset' then
    v_kind := 'reset';
    v_max := private.setting_int('rateLimit.email.resetPerEmailMax');
  else
    raise exception 'unknown email purpose' using errcode = 'invalid_parameter_value';
  end if;
  if p_ip_hash is not null then
    perform pg_advisory_xact_lock(hashtext('email_rate_hit:' || p_ip_hash));
  end if;
  perform pg_advisory_xact_lock(hashtext('email_rate_hit:' || p_email_hash));
  delete from private.email_rate_hits where at < v_since;
  if (p_ip_hash is not null and
      (select count(*) from private.email_rate_hits where kind = 'ip' and key_hash = p_ip_hash and at >= v_since)
        >= private.setting_int('rateLimit.email.perIpMax'))
     or (select count(*) from private.email_rate_hits where kind = v_kind and key_hash = p_email_hash and at >= v_since)
       >= v_max then
    return false;
  end if;
  insert into private.email_rate_hits (kind, key_hash) values (v_kind, p_email_hash);
  if p_ip_hash is not null then
    insert into private.email_rate_hits (kind, key_hash) values ('ip', p_ip_hash);
  end if;
  return true;
end $$;

revoke execute on function public.email_rate_hit(text, text, text) from public, anon, authenticated;
grant execute on function public.email_rate_hit(text, text, text) to service_role;

-- True when a login record (confirmed or not) has this email.
create function public.account_exists(p_email text) returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (select 1 from auth.users where lower(email) = lower(trim(p_email)))
$$;

revoke execute on function public.account_exists(text) from public, anon, authenticated;
grant execute on function public.account_exists(text) to service_role;
