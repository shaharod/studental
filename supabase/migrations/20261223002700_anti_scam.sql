-- =============================================================================
-- Studental migration 27 (M5 L1, 2026-12-22): anti-scam rules.
--
--   1. Names are letters only (any language, with accents and vowel marks), starting with a
--      letter, plus the separators in text.nameSeparators (space, hyphen, apostrophes, Hebrew
--      geresh and maqaf). No digits, dots, slashes or @: a name can't carry a link or a phone.
--      Checked in set_my_name and at sign-up (handle_new_user). Existing names are left as they
--      are (no table constraint), so old accounts keep working; the next change must follow the rule.
--   2. No web addresses in text that partners or patients see: procedure names (appointments,
--      booking links, log entries) and the booking link's address and note.
--   3. When I change my name, each partner gets a fixed-sentence notice in the Schedule inbox:
--      "<old full name> changed their name to <new full name>." (kind 'name_change'; no buttons;
--      pushed like other notices). old_name / new_name are personal data: both foreign keys of
--      schedule_notices cascade on account deletion, so the notice goes when EITHER the actor or
--      the recipient account is deleted; inbox tidying removes it after the usual archive time.
--
-- The TypeScript twins: src/lib/auth/validation.ts (nameRegex), src/lib/text/no-links.ts.
-- (Default privileges for new functions were already fixed in migration 18; a pgTAP test now
-- proves a new private function isn't callable by users.)
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 1. Text rules
-- -----------------------------------------------------------------------------

-- A name part follows the letters-only rule. Postgres's [[:alpha:]] knows letters of every
-- language but not combining marks, so the mark blocks are listed (accents, Hebrew points,
-- Arabic harakat, Indic/Thai/Lao/Myanmar/Khmer blocks, zero-width joiners).
create function private.name_ok(p_name text) returns boolean
language plpgsql stable security definer set search_path = ''
as $$
declare
  v_marks text := chr(768) || '-' || chr(879)       -- U+0300–036F combining accents
               || chr(1155) || '-' || chr(1161)     -- U+0483–0489 Cyrillic marks
               || chr(1425) || '-' || chr(1479)     -- U+0591–05C7 Hebrew points
               || chr(1552) || '-' || chr(1562)     -- U+0610–061A Arabic marks
               || chr(1611) || '-' || chr(1631)     -- U+064B–065F Arabic harakat
               || chr(1648)                         -- U+0670
               || chr(1750) || '-' || chr(1773)     -- U+06D6–06ED
               || chr(2304) || '-' || chr(3583)     -- U+0900–0DFF Indic scripts
               || chr(3584) || '-' || chr(3839)     -- U+0E00–0EFF Thai, Lao
               || chr(4096) || '-' || chr(4255)     -- U+1000–109F Myanmar
               || chr(6016) || '-' || chr(6143)     -- U+1780–17FF Khmer
               || chr(6832) || '-' || chr(6911)     -- U+1AB0–1AFF
               || chr(7616) || '-' || chr(7679)     -- U+1DC0–1DFF
               || chr(8204) || '-' || chr(8205)     -- U+200C–200D zero-width (non-)joiner
               || chr(65056) || '-' || chr(65071);  -- U+FE20–FE2F
  v_rest text;
begin
  if p_name is null or p_name = '' then
    return false;
  end if;
  if substr(p_name, 1, 1) !~ '^[[:alpha:]]$' or p_name ~ '[[:digit:]]' then
    return false;
  end if;
  -- Take out the allowed separators; what's left must be letters and marks only.
  v_rest := translate(p_name, private.setting_text('text.nameSeparators'), '');
  return v_rest ~ ('^[[:alpha:]' || v_marks || ']*$');
end $$;

-- The text has something that looks like a web address (same rules as hasWebAddress in
-- src/lib/text/no-links.ts; endings from text.linkTlds).
create function private.has_web_address(p_text text) returns boolean
language plpgsql stable security definer set search_path = ''
as $$
declare v_tlds text := private.setting_text('text.linkTlds');
begin
  if p_text is null then
    return false;
  end if;
  return p_text ~* '(https?://|www\.)'
      or p_text ~* ('[[:alnum:]-]\.(' || v_tlds || ')([^[:alnum:]]|$)')
      or p_text ~* '[[:alnum:]-]\.[[:alpha:]]{2,}/[^[:space:]]'
      or p_text ~ '(^|[^[:digit:]])[[:digit:]]{1,3}(\.[[:digit:]]{1,3}){3}([^[:digit:]]|$)';
end $$;

create function private.refuse_web_address(p_text text, p_what text) returns void
language plpgsql stable security definer set search_path = ''
as $$
begin
  if private.has_web_address(p_text) then
    raise exception 'web addresses are not allowed in the %', p_what using errcode = 'invalid_parameter_value';
  end if;
end $$;

-- A cleaned-up name part (migration 15) + the letters-only rule.
create or replace function private.clean_name(p_name text, p_required boolean) returns text
language plpgsql stable security definer set search_path = ''
as $$
declare v text := regexp_replace(btrim(coalesce(p_name, '')), '\s+', ' ', 'g');
begin
  if p_required and v = '' then
    raise exception 'a first name is required' using errcode = 'invalid_parameter_value';
  end if;
  if char_length(v) > private.setting_int('profile.nameMaxLength') then
    raise exception 'name is too long (max % characters)', private.setting_int('profile.nameMaxLength')
      using errcode = 'invalid_parameter_value';
  end if;
  if v <> '' and not private.name_ok(v) then
    raise exception 'a name may only have letters' using errcode = 'invalid_parameter_value';
  end if;
  return v;
end $$;

-- Procedure names (appointments, booking links): + no web addresses.
create or replace function private.clean_title(p_title text) returns text
language plpgsql stable security definer set search_path = ''
as $$
declare v text := btrim(coalesce(p_title, ''));
begin
  if v = '' then
    raise exception 'a title (the procedure) is required' using errcode = 'invalid_parameter_value';
  end if;
  if char_length(v) > private.setting_int('appointment.titleMaxLength') then
    raise exception 'title is too long (max % characters)', private.setting_int('appointment.titleMaxLength')
      using errcode = 'invalid_parameter_value';
  end if;
  perform private.refuse_web_address(v, 'procedure');
  return v;
end $$;

-- Course names and log-entry procedures (migration 10): + no web addresses in procedures.
create or replace function private.clean_text(p_text text, p_max_key text, p_what text) returns text
language plpgsql stable security definer set search_path = ''
as $$
declare v text := btrim(coalesce(p_text, ''));
begin
  if v = '' then
    raise exception '% is required', p_what using errcode = 'invalid_parameter_value';
  end if;
  if char_length(v) > private.setting_int(p_max_key) then
    raise exception '% is too long (max % characters)', p_what, private.setting_int(p_max_key)
      using errcode = 'invalid_parameter_value';
  end if;
  if p_what = 'a procedure' then
    perform private.refuse_web_address(v, 'procedure');
  end if;
  return v;
end $$;

-- The booking link's address and note (migration 17): + no web addresses (the patient sees them).
-- (Was immutable; reading settings makes it stable.)
create or replace function private.clean_optional(p_text text, p_max integer, p_what text) returns text
language plpgsql stable security definer set search_path = ''
as $$
declare v text := nullif(btrim(coalesce(p_text, '')), '');
begin
  if v is not null and char_length(v) > p_max then
    raise exception 'the % is too long (max % characters)', p_what, p_max using errcode = 'invalid_parameter_value';
  end if;
  perform private.refuse_web_address(v, p_what);
  return v;
end $$;

-- -----------------------------------------------------------------------------
-- 2. Sign-up: the same name rules (the app checks first; this stops anyone calling the auth API
--    directly with a made-up name). A single display_name (older clients, test helpers) is still
--    split at the first space, under the same rules. No name at all (accounts made in the
--    dashboard) -> text.defaultFirstName (never the email's first part any more: it may have digits or dots).
-- -----------------------------------------------------------------------------
create or replace function private.handle_new_user() returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  v_meta  jsonb := coalesce(new.raw_user_meta_data, '{}'::jsonb);
  v_old   text := regexp_replace(btrim(coalesce(v_meta ->> 'display_name', '')), '\s+', ' ', 'g');
  v_first text := btrim(coalesce(v_meta ->> 'first_name', ''));
  v_last  text := btrim(coalesce(v_meta ->> 'last_name', ''));
  v_workspace_id uuid;
begin
  if v_first = '' and v_old <> '' then
    v_first := split_part(v_old, ' ', 1);
    v_last := btrim(substr(v_old, length(v_first) + 1));
  end if;
  v_first := private.clean_name(v_first, false);
  v_last := private.clean_name(v_last, false);
  if v_first = '' then
    v_first := private.setting_text('text.defaultFirstName');
  end if;

  insert into public.profiles (user_id, first_name, last_name) values (new.id, v_first, v_last);

  insert into public.workspaces (name, owner_user_id)
  values (v_first, new.id)
  returning id into v_workspace_id;

  insert into public.workspace_roles (workspace_id, key, label, counts_as) values
    (v_workspace_id, 'main', 'Main', 'main'),
    (v_workspace_id, 'assistant', 'Assistant', 'assistant');

  insert into public.workspace_members (workspace_id, user_id, status)
  values (v_workspace_id, new.id, 'active');

  return new;
end $$;

-- -----------------------------------------------------------------------------
-- 3. Name-change notices
-- -----------------------------------------------------------------------------
alter table public.schedule_notices
  add column old_name text,
  add column new_name text;
alter table public.schedule_notices drop constraint schedule_notices_kind_check;
alter table public.schedule_notices add constraint schedule_notices_kind_check
  check (kind in ('change', 'approved', 'name_change'));
alter table public.schedule_notices add constraint schedule_notices_names_check
  check ((kind = 'name_change') = (old_name is not null and new_name is not null));

-- Change my name; if it really changed, tell each partner.
create or replace function public.set_my_name(p_first text, p_last text) returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_me    uuid := auth.uid();
  v_first text;
  v_last  text;
  v_old   text;
  v_new   text;
  v_action uuid := gen_random_uuid();
begin
  if not private.session_ok() then
    raise exception 'not logged in' using errcode = 'insufficient_privilege';
  end if;
  v_first := private.clean_name(p_first, true);
  v_last := private.clean_name(p_last, false);
  select btrim(first_name || ' ' || last_name) into v_old from public.profiles where user_id = v_me;
  v_new := btrim(v_first || ' ' || v_last);

  update public.profiles set first_name = v_first, last_name = v_last where user_id = v_me;

  if v_old is distinct from v_new then
    insert into public.schedule_notices (recipient_id, actor_id, action_id, kind, old_name, new_name)
    select pid, v_me, v_action, 'name_change', v_old, v_new from private.partners_of(v_me) pid;
  end if;
end $$;

-- The Schedule inbox list (migration 26) + the names of a name-change notice.
drop function public.my_inbox_notices();
create function public.my_inbox_notices()
returns table (
  id uuid, actor_id uuid, actor_name text, created_at timestamptz, opened jsonb, removed jsonb,
  read boolean, archived boolean, outcome text, can_open_same boolean, remove_choice text, kind text,
  old_name text, new_name text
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
         n.kind = 'change' and (n.outcome is null or n.outcome = 'ok')
           and not isempty(private.open_same_target(n.actor_id, n.opened)),
         case when n.outcome is null and n.kind = 'change' then private.removal_choice(n.actor_id, n.removed) end,
         n.kind, n.old_name, n.new_name
  from public.schedule_notices n
  left join public.profiles p on p.user_id = n.actor_id
  where n.recipient_id = auth.uid() and n.deleted_at is null
  order by n.created_at desc;
end $$;

-- Push (migration 22) + the names; a name-change notice has no times but is still sent.
drop function public.push_take(integer);
create function public.push_take(p_limit integer)
returns table (
  queue_id bigint, user_id uuid, kind text, skip boolean,
  starts_at timestamptz,                       -- booking_request
  notice_kind text, actor_name text,           -- schedule_notice
  opened jsonb, removed jsonb,
  badge integer, devices jsonb,                -- [{ endpoint, p256dh, auth }]
  old_name text, new_name text                 -- schedule_notice, kind name_change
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
           else n.id is null or n.outcome is not null
                or (n.kind <> 'name_change' and isempty(n.opened) and isempty(n.removed))
         end,
         a.starts_at,
         n.kind, p.first_name,
         case when n.id is null then null else private.spans_json(n.opened) end,
         case when n.id is null then null else private.spans_json(n.removed) end,
         private.inbox_count(c.user_id),
         coalesce((select jsonb_agg(jsonb_build_object('endpoint', s.endpoint, 'p256dh', s.p256dh, 'auth', s.auth))
                   from public.push_subscriptions s where s.user_id = c.user_id), '[]'::jsonb),
         n.old_name, n.new_name
  from claimed c
  left join public.appointments a on c.kind = 'booking_request' and a.id = c.source_id
  left join public.schedule_notices n on c.kind = 'schedule_notice' and n.id = c.source_id
  left join public.profiles p on p.user_id = n.actor_id
  order by c.created_at;
end $$;

-- -----------------------------------------------------------------------------
-- 4. Who may call what
-- -----------------------------------------------------------------------------
revoke execute on function
  private.name_ok(text),
  private.has_web_address(text),
  private.refuse_web_address(text, text)
from public, anon, authenticated;

revoke execute on function public.my_inbox_notices(), public.push_take(integer) from public, anon, authenticated;
grant execute on function public.my_inbox_notices() to authenticated;
grant execute on function public.push_take(integer) to service_role;
