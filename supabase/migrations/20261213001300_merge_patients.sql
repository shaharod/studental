-- =============================================================================
-- Studental migration 13 (2026-12-13): duplicate patients (user's design).
--
--   * merge_my_patients(keep, drop): two of MY patients are the same person. Every
--     appointment of `drop` (upcoming, past and cancelled) moves to `keep`, then `drop`
--     is deleted: its locked name/phone go with it, and its id goes into deleted_patients
--     so my other devices forget it. The kept name and phone are saved by the browser
--     (they never come here readable). Appointment ids don't change, so course reviews
--     and counted procedures stay as they are. Its "not the same person" marks move to `keep`.
--   * patient_not_same: pairs of my patients I said are NOT the same person, so
--     "Find Duplicates" doesn't show them again. Patient ids only (they reveal nothing),
--     so every device agrees. "Find Similar" on a patient's page still shows them, and
--     can take the mark off (for a wrong tap).
-- =============================================================================

create table public.patient_not_same (
  owner_user_id uuid not null references auth.users (id) on delete cascade,
  patient_a     uuid not null references public.patients (id) on delete cascade,
  patient_b     uuid not null references public.patients (id) on delete cascade,
  created_at    timestamptz not null default now(),
  primary key (patient_a, patient_b),
  check (patient_a < patient_b)   -- one row per pair, whatever the order it was marked in
);
create index patient_not_same_owner on public.patient_not_same (owner_user_id);
create index patient_not_same_b on public.patient_not_same (patient_b);

-- Both patients are mine, in a workspace I'm active in, and the same workspace. Else raises.
create function private.require_my_two_patients(p_one uuid, p_two uuid) returns void
language plpgsql stable security definer set search_path = ''
as $$
begin
  if p_one is null or p_two is null or p_one = p_two then
    raise exception 'pick two different patients' using errcode = 'invalid_parameter_value';
  end if;
  if (
    select count(*) from public.patients p
    where p.id in (p_one, p_two) and p.owner_user_id = auth.uid() and private.is_active_member(p.workspace_id)
  ) <> 2 or (select count(distinct workspace_id) from public.patients where id in (p_one, p_two)) <> 1 then
    raise exception 'both patients must be yours' using errcode = 'insufficient_privilege';
  end if;
end $$;

create function public.merge_my_patients(p_keep uuid, p_drop uuid) returns void
language plpgsql security definer set search_path = ''
as $$
begin
  perform private.require_member();
  perform private.require_my_two_patients(p_keep, p_drop);
  update public.appointments set patient_id = p_keep where patient_id = p_drop;
  -- "Not the same person" marks of the merged-away patient now apply to the kept one.
  insert into public.patient_not_same (owner_user_id, patient_a, patient_b)
  select auth.uid(), least(p_keep, other), greatest(p_keep, other)
  from (
    select case when patient_a = p_drop then patient_b else patient_a end as other
    from public.patient_not_same
    where p_drop in (patient_a, patient_b) and owner_user_id = auth.uid()
  ) marks
  where other <> p_keep
  on conflict do nothing;
  delete from public.patients where id = p_drop;   -- locked details and its old marks go too (cascade)
  insert into public.deleted_patients (patient_id, owner_user_id) values (p_drop, auth.uid())
  on conflict (patient_id) do nothing;
end $$;

-- Mark (p_not_same = true) or unmark two of my patients as "not the same person".
create function public.set_patients_not_same(p_one uuid, p_two uuid, p_not_same boolean) returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_a uuid := least(p_one, p_two);
  v_b uuid := greatest(p_one, p_two);
begin
  perform private.require_member();
  perform private.require_my_two_patients(p_one, p_two);
  if p_not_same then
    insert into public.patient_not_same (owner_user_id, patient_a, patient_b) values (auth.uid(), v_a, v_b)
    on conflict do nothing;
  else
    delete from public.patient_not_same where patient_a = v_a and patient_b = v_b and owner_user_id = auth.uid();
  end if;
end $$;

alter table public.patient_not_same enable row level security;
revoke all on public.patient_not_same from anon, authenticated;
grant select on public.patient_not_same to authenticated;
create policy patient_not_same_select on public.patient_not_same for select to authenticated
  using (owner_user_id = auth.uid() and private.session_ok());

revoke execute on function private.require_my_two_patients(uuid, uuid) from public, anon, authenticated;
revoke execute on function public.merge_my_patients(uuid, uuid) from public, anon;
grant execute on function public.merge_my_patients(uuid, uuid) to authenticated;
revoke execute on function public.set_patients_not_same(uuid, uuid, boolean) from public, anon;
grant execute on function public.set_patients_not_same(uuid, uuid, boolean) to authenticated;
