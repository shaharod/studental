-- The switch for patient names and phones (config patients.namesOn, mirrored to app_settings).
-- Off: the server takes no locked names, not even from an old copy of the app that is still open.
-- Rows already saved are NOT deleted here (a one-time step when going live).
create or replace function public.save_patient_details(p_patient_id uuid, p_locked text, p_key_version integer, p_proof text)
returns timestamptz
language plpgsql security definer set search_path = ''
as $$
declare v_now timestamptz := now();
begin
  perform private.require_member();
  if not private.setting_bool('patients.namesOn') then
    raise exception 'patient names are off' using errcode = 'feature_not_supported';
  end if;
  perform private.assert_locked_text(p_locked);
  perform private.lock_my_keys();  -- a key change and a save never cross
  if p_key_version is distinct from private.my_key_version() then
    raise exception 'key changed' using errcode = 'object_not_in_prerequisite_state';
  end if;
  perform private.check_proof(p_proof);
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
