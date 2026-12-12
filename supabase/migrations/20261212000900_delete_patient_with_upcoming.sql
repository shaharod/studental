-- =============================================================================
-- Studental migration 9 (stage B3, 2026-12-12): deleting a patient who still has
-- upcoming appointments, in one step (user's request).
--
--   * delete_my_patient(id, cancel_upcoming): as in migration 8, plus: with
--     cancel_upcoming = true, the patient's upcoming appointments go too, in the same
--     transaction (so the patient and their appointments always go together).
--     Without it, an upcoming appointment still refuses the delete (the app then asks).
--   * An upcoming appointment that SOMEONE ELSE owns (e.g. my partner booked it) always
--     refuses: I never cancel my partner's appointment. Patients aren't shared today, so
--     this is rare; whether they should be is a question for the partner (docs/PLAN.md).
-- =============================================================================

drop function public.delete_my_patient(uuid);

create function public.delete_my_patient(p_patient_id uuid, p_cancel_upcoming boolean default false) returns void
language plpgsql security definer set search_path = ''
as $$
begin
  perform private.require_member();
  if not exists (
    select 1 from public.patients p
    where p.id = p_patient_id and p.owner_user_id = auth.uid() and private.is_active_member(p.workspace_id)
  ) then
    raise exception 'only the patient''s owner can delete them' using errcode = 'insufficient_privilege';
  end if;
  if exists (
    select 1 from public.appointments a
    where a.patient_id = p_patient_id and a.status = 'scheduled' and a.ends_at > now()
      and a.owner_user_id <> auth.uid()
  ) then
    raise exception 'someone else has an upcoming appointment with this patient'
      using errcode = 'object_not_in_prerequisite_state';
  end if;
  if not p_cancel_upcoming and exists (
    select 1 from public.appointments a
    where a.patient_id = p_patient_id and a.status = 'scheduled' and a.ends_at > now()
  ) then
    raise exception 'the patient has upcoming appointments' using errcode = 'object_in_use';
  end if;
  delete from public.appointments where patient_id = p_patient_id;   -- participants go too (cascade)
  delete from public.patients where id = p_patient_id;               -- patient_details go too (cascade)
  insert into public.deleted_patients (patient_id, owner_user_id) values (p_patient_id, auth.uid())
  on conflict (patient_id) do nothing;
end $$;

revoke execute on function public.delete_my_patient(uuid, boolean) from public, anon;
grant execute on function public.delete_my_patient(uuid, boolean) to authenticated;
