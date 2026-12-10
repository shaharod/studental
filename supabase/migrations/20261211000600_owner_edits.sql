-- =============================================================================
-- Studental migration 6 (user decision, 2026-12-11): only the appointment's OWNER
-- (the main member, whose patient it is) may change it: move/resize, rename, cancel.
-- The assistant sees it but can't change it.
-- =============================================================================

-- Raises unless the caller owns this appointment (in their workspace).
create function private.assert_owner(p_id uuid) returns void
language plpgsql stable security definer set search_path = ''
as $$
begin
  if not exists (
    select 1 from public.appointments
    where id = p_id and owner_user_id = auth.uid() and workspace_id = private.require_member()
  ) then
    raise exception 'only the owner can change this appointment' using errcode = 'insufficient_privilege';
  end if;
end $$;
revoke execute on function private.assert_owner(uuid) from public, anon;

create or replace function public.move_appointment(p_id uuid, p_start timestamptz, p_end timestamptz) returns void
language plpgsql security definer set search_path = ''
as $$
declare v_people integer;
begin
  perform private.assert_owner(p_id);
  update public.appointments set starts_at = p_start, ends_at = p_end
  where id = p_id and status = 'scheduled';
  if not found then
    raise exception 'only scheduled appointments can be moved' using errcode = 'invalid_parameter_value';
  end if;
  -- One person in it: no free time needed (migration 5). Two: both must be free.
  select count(*) into v_people from public.appointment_participants where appointment_id = p_id and is_active;
  perform private.assert_appointment_allowed(p_id, v_people > 1);
end $$;

create or replace function public.rename_appointment(p_id uuid, p_title text) returns void
language plpgsql security definer set search_path = ''
as $$
begin
  perform private.assert_owner(p_id);
  update public.appointments set title = private.clean_title(p_title) where id = p_id;
end $$;

create or replace function public.cancel_appointment(p_id uuid) returns void
language plpgsql security definer set search_path = ''
as $$
begin
  perform private.assert_owner(p_id);
  update public.appointments set status = 'cancelled' where id = p_id;
end $$;
