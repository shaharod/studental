-- =============================================================================
-- Studental migration 4: "mark me free and book" in one step.
-- When I book a patient at a time I haven't marked as free, the app can offer to
-- mark it free for me. Both happen in one transaction: if the booking fails
-- (e.g. my partner isn't free), my free time is NOT added either.
-- =============================================================================
create function public.create_appointment_marking_me_free(
  p_kind text, p_start timestamptz, p_end timestamptz,
  p_my_role text default 'main', p_patient_id uuid default null, p_with_partner boolean default true
) returns uuid
language plpgsql security definer set search_path = ''
as $$
begin
  perform public.add_availability(p_start, p_end);
  return public.create_appointment(p_kind, p_start, p_end, p_my_role, p_patient_id, p_with_partner);
end $$;

revoke execute on function
  public.create_appointment_marking_me_free(text, timestamptz, timestamptz, text, uuid, boolean)
from public, anon;
grant execute on function
  public.create_appointment_marking_me_free(text, timestamptz, timestamptz, text, uuid, boolean)
to authenticated;
