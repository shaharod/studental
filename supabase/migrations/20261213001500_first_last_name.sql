-- =============================================================================
-- Studental migration 15 (user, 2026-12-13): first name + last name.
--
--   * Sign-up asks for a first name and a last name. The app speaks of people by their
--     FIRST name ("Meredith assists", "Join Meredith's Calendar?"); the full name is shown where
--     it tells people apart (the Partner screen, calendar initials, the Excel export).
--   * display_name stays, now always equal to the first name (worked out by the database),
--     so everything that already says the partner's name now says their first name.
--   * set_my_name(): change my own name (Account Settings, the pencil next to it).
--   * Existing accounts: the first word of the old name becomes the first name, the rest
--     the last name.
-- =============================================================================

alter table public.profiles add column first_name text, add column last_name text;

update public.profiles
set first_name = left(split_part(btrim(display_name), ' ', 1), private.setting_int('profile.nameMaxLength')),
    last_name  = left(btrim(substr(btrim(display_name), length(split_part(btrim(display_name), ' ', 1)) + 1)),
                      private.setting_int('profile.nameMaxLength'));

alter table public.profiles
  alter column first_name set not null,
  alter column last_name set not null,
  alter column last_name set default '',
  add constraint profiles_first_name_length check (char_length(first_name) between 1 and 80),
  add constraint profiles_last_name_length check (char_length(last_name) <= 80);

-- display_name = the first name, always (clients can no longer write it).
revoke update on public.profiles from authenticated;
alter table public.profiles drop column display_name;
alter table public.profiles add column display_name text generated always as (first_name) stored;
grant update (locale) on public.profiles to authenticated;

-- A cleaned-up name part: spaces trimmed (and runs of spaces made one), not too long.
create function private.clean_name(p_name text, p_required boolean) returns text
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
  return v;
end $$;

-- Change my name.
create function public.set_my_name(p_first text, p_last text) returns void
language plpgsql security definer set search_path = ''
as $$
begin
  if not private.session_ok() then
    raise exception 'not logged in' using errcode = 'insufficient_privilege';
  end if;
  update public.profiles
  set first_name = private.clean_name(p_first, true), last_name = private.clean_name(p_last, false)
  where user_id = auth.uid();
end $$;

-- New user: first and last name from sign-up (older clients sent one display_name: split it).
create or replace function private.handle_new_user() returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  v_meta  jsonb := coalesce(new.raw_user_meta_data, '{}'::jsonb);
  v_old   text := btrim(coalesce(v_meta ->> 'display_name', ''));
  v_first text := btrim(coalesce(v_meta ->> 'first_name', ''));
  v_last  text := btrim(coalesce(v_meta ->> 'last_name', ''));
  v_max   integer := private.setting_int('profile.nameMaxLength');
  v_workspace_id uuid;
begin
  if v_first = '' and v_old <> '' then
    v_first := split_part(v_old, ' ', 1);
    v_last := btrim(substr(v_old, length(v_first) + 1));
  end if;
  if v_first = '' then
    v_first := coalesce(nullif(split_part(new.email, '@', 1), ''), 'Student');
  end if;
  v_first := left(v_first, v_max);
  v_last := left(v_last, v_max);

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

revoke execute on all functions in schema private from public, anon;
revoke execute on function public.set_my_name(text, text) from public, anon;
grant execute on function public.set_my_name(text, text) to authenticated;
