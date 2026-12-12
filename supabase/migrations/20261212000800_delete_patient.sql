-- =============================================================================
-- Studental migration 8 (stage B3, 2026-12-12): deleting one of MY patients.
--
--   * delete_my_patient(id): only the patient's owner (the MAIN member). Refused while
--     the patient has an upcoming (not cancelled) appointment: cancel those first, so a
--     partner's calendar never loses an appointment without notice. Past and cancelled
--     appointments go with the patient, and so does the locked name + phone.
--   * deleted_patients: the ids of my deleted patients (no names, no codes), so my OTHER
--     devices can forget their copy of the name too. Only I can see my rows.
-- =============================================================================

create table public.deleted_patients (
  patient_id    uuid primary key,
  owner_user_id uuid not null references auth.users (id) on delete cascade,
  deleted_at    timestamptz not null default now()
);
create index deleted_patients_owner on public.deleted_patients (owner_user_id);

create function public.delete_my_patient(p_patient_id uuid) returns void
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
  ) then
    raise exception 'the patient has upcoming appointments' using errcode = 'object_in_use';
  end if;
  delete from public.appointments where patient_id = p_patient_id;   -- participants go too (cascade)
  delete from public.patients where id = p_patient_id;               -- patient_details go too (cascade)
  insert into public.deleted_patients (patient_id, owner_user_id) values (p_patient_id, auth.uid())
  on conflict (patient_id) do nothing;
end $$;

alter table public.deleted_patients enable row level security;
revoke all on public.deleted_patients from anon, authenticated;
grant select on public.deleted_patients to authenticated;
create policy deleted_patients_select on public.deleted_patients for select to authenticated
  using (owner_user_id = auth.uid() and private.session_ok());

revoke execute on function public.delete_my_patient(uuid) from public, anon;
grant execute on function public.delete_my_patient(uuid) to authenticated;
