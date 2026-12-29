-- Hebrew + English (HE stage, migration 41).
-- The language choice is on the profile (same on every device; emails + push go out in it).
-- "Address me as" (male / female) picks the Hebrew forms; null = not chosen = neutral wording.

alter table public.profiles
  add column address_as text check (address_as in ('m', 'f'));

-- A new account starts with the language it signed up in (the sign-up form sends user_metadata.locale,
-- from the language the pages were shown in). Anything else = null = follow the browser.
create or replace function private.profile_locale_from_signup() returns trigger
language plpgsql security definer set search_path = ''
as $$
declare v text;
begin
  if new.locale is null then
    select raw_user_meta_data ->> 'locale' into v from auth.users where id = new.user_id;
    if v in ('he', 'en') then new.locale := v; end if;
  end if;
  return new;
end $$;

create trigger profiles_locale_from_signup before insert on public.profiles
  for each row execute function private.profile_locale_from_signup();

-- Set my language and/or "address me as" (Account Settings, the login page switch after login).
-- null leaves that value as it is; '' clears "address me as" (back to neutral).
create or replace function public.set_my_language(p_locale text, p_address_as text) returns void
language plpgsql security definer set search_path = ''
as $$
begin
  if not private.session_ok() then
    raise exception 'not logged in' using errcode = 'insufficient_privilege';
  end if;
  if p_locale is not null and p_locale not in ('he', 'en') then
    raise exception 'unknown language' using errcode = 'invalid_parameter_value';
  end if;
  if p_address_as is not null and p_address_as not in ('', 'm', 'f') then
    raise exception 'unknown address choice' using errcode = 'invalid_parameter_value';
  end if;
  update public.profiles set
    locale = coalesce(p_locale, locale),
    address_as = case when p_address_as is null then address_as else nullif(p_address_as, '') end
  where user_id = auth.uid();
end $$;

revoke all on function public.set_my_language(text, text) from public, anon;
grant execute on function public.set_my_language(text, text) to authenticated;

-- Direct column updates go through the function only (it checks a full login).
revoke update (locale) on public.profiles from authenticated;
