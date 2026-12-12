-- =============================================================================
-- Studental migration 7 (Revision 3, user decision 2026-12-12): patient names sync
-- between MY devices, LOCKED.
--
-- Each device locks (encrypts) a patient's name + phone with the owner's recovery key
-- before sending it. The server stores only that locked text: it has no key and can't
-- read it. The key never leaves the owner's devices; nobody else holds one (no escrow).
--
--   * patient_sync:    one row per user who turned sync on, with a "key check": a known
--                      text locked with the key, so a device can tell whether a pasted
--                      key is the right one.
--   * patient_details: one row per patient, the locked name + phone.
--
-- ONLY the owner can see these rows. Not the partner (not even the locked text), not
-- other workspaces. Writes go through the functions below (no direct insert/update/delete).
-- =============================================================================

create table public.patient_sync (
  user_id    uuid primary key references auth.users (id) on delete cascade,
  key_check  text not null,
  created_at timestamptz not null default now()
);

create table public.patient_details (
  patient_id    uuid primary key references public.patients (id) on delete cascade,
  owner_user_id uuid not null references auth.users (id) on delete cascade,
  locked        text not null,
  -- Server time of the last change: the newest change wins between devices.
  updated_at    timestamptz not null default now()
);
create index patient_details_owner on public.patient_details (owner_user_id);

-- Raises unless the text is present and not longer than the configured limit.
create function private.assert_locked_text(p_text text) returns void
language plpgsql stable security definer set search_path = ''
as $$
begin
  if p_text is null or length(p_text) = 0 then
    raise exception 'locked text is empty' using errcode = 'invalid_parameter_value';
  end if;
  if length(p_text) > private.setting_int('patients.lockedMaxChars') then
    raise exception 'locked text is too long' using errcode = 'invalid_parameter_value';
  end if;
end $$;

-- Turn sync on: store my key check. Only once; to use a new key, reset first.
create function public.start_patient_sync(p_key_check text) returns void
language plpgsql security definer set search_path = ''
as $$
begin
  perform private.require_member();
  perform private.assert_locked_text(p_key_check);
  if exists (select 1 from public.patient_sync where user_id = auth.uid()) then
    raise exception 'sync is already on' using errcode = 'unique_violation';
  end if;
  insert into public.patient_sync (user_id, key_check) values (auth.uid(), p_key_check);
end $$;

-- Save (add or replace) the locked name + phone of one of MY patients. Returns the server time.
create function public.save_patient_details(p_patient_id uuid, p_locked text) returns timestamptz
language plpgsql security definer set search_path = ''
as $$
declare v_now timestamptz := now();
begin
  perform private.require_member();
  perform private.assert_locked_text(p_locked);
  if not exists (select 1 from public.patient_sync where user_id = auth.uid()) then
    raise exception 'sync is off' using errcode = 'object_not_in_prerequisite_state';
  end if;
  if not exists (
    select 1 from public.patients p
    where p.id = p_patient_id and p.owner_user_id = auth.uid() and private.is_active_member(p.workspace_id)
  ) then
    raise exception 'only the patient''s owner can save their details' using errcode = 'insufficient_privilege';
  end if;
  insert into public.patient_details (patient_id, owner_user_id, locked, updated_at)
  values (p_patient_id, auth.uid(), p_locked, v_now)
  on conflict (patient_id) do update set locked = excluded.locked, updated_at = excluded.updated_at;
  return v_now;
end $$;

-- Remove the locked details of one of MY patients (e.g. the name was deleted). No error if none.
create function public.remove_patient_details(p_patient_id uuid) returns void
language plpgsql security definer set search_path = ''
as $$
begin
  perform private.require_member();
  delete from public.patient_details where patient_id = p_patient_id and owner_user_id = auth.uid();
end $$;

-- Start over (e.g. the key is lost on every device): removes my key check and ALL my locked details.
create function public.reset_patient_sync() returns void
language plpgsql security definer set search_path = ''
as $$
begin
  perform private.require_member();
  delete from public.patient_details where owner_user_id = auth.uid();
  delete from public.patient_sync where user_id = auth.uid();
end $$;

-- -----------------------------------------------------------------------------
-- Security: only the owner reads; nobody writes directly.
-- -----------------------------------------------------------------------------
alter table public.patient_sync    enable row level security;
alter table public.patient_details enable row level security;

revoke all on public.patient_sync, public.patient_details from anon, authenticated;
grant select on public.patient_sync, public.patient_details to authenticated;

create policy patient_sync_select on public.patient_sync for select to authenticated
  using (user_id = auth.uid() and private.session_ok());
create policy patient_details_select on public.patient_details for select to authenticated
  using (owner_user_id = auth.uid() and private.session_ok());

revoke execute on function
  private.assert_locked_text(text),
  public.start_patient_sync(text),
  public.save_patient_details(uuid, text),
  public.remove_patient_details(uuid),
  public.reset_patient_sync()
from public, anon;
grant execute on function
  public.start_patient_sync(text),
  public.save_patient_details(uuid, text),
  public.remove_patient_details(uuid),
  public.reset_patient_sync()
to authenticated;
