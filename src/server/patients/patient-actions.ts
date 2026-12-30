"use server";
/**
 * Server actions for one of MY patients (stage B3): the patient page, adding a patient from
 * My Patients (no appointment needed) and deleting a patient.
 *
 * PRIVACY: codes, times and procedures only. Names and phones never come here; the
 * browser adds them from this device (or the locked synced copy).
 */
import { FORMER_PARTNER, participantId } from "@/lib/partners/former";
import { getT } from "@/lib/i18n/server";
import { z } from "@/lib/zod";
import type { ActionResult, PatientCode, Role } from "@/lib/calendar/types";
import { requireUser } from "@/server/auth/session";
import { createSupabaseServerClient } from "@/server/supabase/server-client";


/** One appointment of the patient, as the patient page shows it. */
export type PatientVisit = {
  id: string;
  start: string;
  end: string;
  /** The procedure, or null for old appointments without one. */
  title: string | null;
  /** My role in it (on my own patients' page: normally main). */
  myRole: Role;
  /** My partner's name when they are in it too, and their role. */
  /** (name = first name; fullName = first + last, for the Excel file.) */
  partner: { id: string; name: string; fullName?: string; role: Role } | null;
  /** The main, whose patient it is; and everyone in it. */
  ownerUserId: string;
  participants: { userId: string; role: Role }[];
  /** I own it (booked it as main), so I may change or cancel it. */
  mine: boolean;
  /** When it was booked, and by whom ("me" or my partner's name). */
  bookedAt: string;
  bookedBy: "me" | string;
  bookedByFullName?: string;
};

export type PatientPage = { id: string; code: string; visits: PatientVisit[] };

/**
 * A new patient of mine, from My Patients (no appointment yet): the server makes the code; the
 * browser then saves the name and phone on this device (locked for my other devices).
 */
export async function createMyPatient(): Promise<ActionResult<PatientCode>> {
  const user = await requireUser();
  const supabase = await createSupabaseServerClient();
  const { data: id, error } = await supabase.rpc("create_patient");
  if (error || !id) return { ok: false, error: (await getT()).common.serverUnreachable };
  const { data, error: readError } = await supabase.from("patients").select("id, code").eq("id", id).single();
  if (readError) return { ok: false, error: (await getT()).common.serverUnreachable };
  return { ok: true, data: { id: data.id, code: data.code, ownerUserId: user.id } };
}

/**
 * One of MY patients (I'm the main member), found by code, with their scheduled
 * appointments (cancelled ones aren't shown). null = no such patient of mine.
 */
export async function getMyPatient(code: string): Promise<ActionResult<PatientPage | null>> {
  if (!z.string().min(1).max(40).safeParse(code).success) return { ok: true, data: null };
  const user = await requireUser();
  const supabase = await createSupabaseServerClient();

  const { data: patient, error } = await supabase
    .from("patients")
    .select("id, code")
    .eq("code", code)
    .eq("owner_user_id", user.id)
    .maybeSingle();
  if (error) return { ok: false, error: (await getT()).common.serverUnreachable };
  if (!patient) return { ok: true, data: null };
  const visits = await visitsOf(supabase, user.id, [patient.id]);
  if (!visits) return { ok: false, error: (await getT()).common.serverUnreachable };
  return { ok: true, data: { id: patient.id, code: patient.code, visits: visits.get(patient.id) ?? [] } };
}

/**
 * ALL my patients (I'm the main member) with their scheduled appointments, for the Export
 * file. Codes, times and procedures only: the browser adds names and phones.
 */
export async function listMyPatientsWithVisits(): Promise<ActionResult<PatientPage[]>> {
  const user = await requireUser();
  const supabase = await createSupabaseServerClient();
  const { data: patients, error } = await supabase.from("patients").select("id, code").eq("owner_user_id", user.id);
  if (error) return { ok: false, error: (await getT()).common.serverUnreachable };
  const visits = await visitsOf(supabase, user.id, patients.map((p) => p.id as string));
  if (!visits) return { ok: false, error: (await getT()).common.serverUnreachable };
  return {
    ok: true,
    data: patients.map((p) => ({ id: p.id as string, code: p.code as string, visits: visits.get(p.id as string) ?? [] })),
  };
}

/** The scheduled appointments of these patients, by patient id, oldest first. null = the database failed. */
async function visitsOf(
  supabase: Awaited<ReturnType<typeof createSupabaseServerClient>>,
  meId: string,
  patientIds: string[],
): Promise<Map<string, PatientVisit[]> | null> {
  const out = new Map<string, PatientVisit[]>();
  if (patientIds.length === 0) return out;
  const [appointments, titles] = await Promise.all([
    supabase
      .from("appointments")
      .select(
        "id, patient_id, starts_at, ends_at, created_at, created_by, owner_user_id, appointment_participants(user_id, workspace_roles(key))",
      )
      .in("patient_id", patientIds)
      .eq("status", "scheduled")
      .order("starts_at"),
    // Titles only of the appointments I'm in (the database won't give out others): all of them.
    supabase.rpc("my_appointment_titles", { p_from: "-infinity", p_to: "infinity" }),
  ]);
  if (appointments.error || titles.error) return null;
  const titleOf = new Map((titles.data as { appointment_id: string; title: string }[]).map((t) => [t.appointment_id, t.title]));

  type Row = {
    id: string;
    patient_id: string;
    starts_at: string;
    ends_at: string;
    created_at: string;
    created_by: string | null;
    owner_user_id: string;
    appointment_participants: { user_id: string | null; workspace_roles: { key: string } | null }[];
  };
  const rows = appointments.data as unknown as Row[];

  const partnerIds = [
    ...new Set(rows.flatMap((r) => [r.created_by, ...r.appointment_participants.map((p) => p.user_id)])),
  ].filter((id): id is string => id !== null && id !== meId);
  const { data: profiles } = partnerIds.length
    ? await supabase.from("profiles").select("user_id, first_name, last_name").in("user_id", partnerIds)
    : { data: [] };
  const profileOf = (id: string) => (profiles ?? []).find((p) => p.user_id === id);
  // null = a partner who deleted their account (L3): "A former partner".
  const nameOf = (id: string | null) =>
    id === null ? FORMER_PARTNER.name : ((profileOf(id)?.first_name as string | undefined) ?? "");
  const fullNameOf = (id: string | null) => {
    const p = id === null ? undefined : profileOf(id);
    return p ? `${p.first_name} ${p.last_name}`.trim() : nameOf(id);
  };

  for (const r of rows) {
    const other = r.appointment_participants.find((p) => p.user_id !== meId);
    const mine = r.appointment_participants.find((p) => p.user_id === meId);
    const visit: PatientVisit = {
      id: r.id,
      start: r.starts_at,
      end: r.ends_at,
      title: titleOf.get(r.id) ?? null,
      myRole: mine?.workspace_roles?.key === "assistant" ? "assistant" : "main",
      partner: other
        ? { id: participantId(other.user_id), name: nameOf(other.user_id), fullName: fullNameOf(other.user_id), role: other.workspace_roles?.key === "assistant" ? "assistant" : "main" }
        : null,
      ownerUserId: r.owner_user_id,
      participants: r.appointment_participants.map((p) => ({
        userId: participantId(p.user_id),
        role: p.workspace_roles?.key === "assistant" ? "assistant" : "main",
      })),
      mine: r.owner_user_id === meId,
      bookedAt: r.created_at,
      bookedBy: r.created_by === meId ? "me" : nameOf(r.created_by),
      bookedByFullName: r.created_by === meId ? undefined : fullNameOf(r.created_by),
    };
    out.set(r.patient_id, [...(out.get(r.patient_id) ?? []), visit]);
  }
  return out;
}

/**
 * Delete one of MY patients, with their past appointments and the locked name/phone.
 * With cancelUpcoming, their upcoming appointments are cancelled in the same step (also off
 * my partner's calendar); without it, an upcoming appointment refuses the delete.
 * An upcoming appointment my partner owns always refuses.
 */
export async function deleteMyPatient(patientId: string, cancelUpcoming = false): Promise<ActionResult> {
  if (!z.uuid().safeParse(patientId).success) return { ok: false, error: (await getT()).common.serverUnreachable };
  await requireUser();
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.rpc("delete_my_patient", {
    p_patient_id: patientId,
    p_cancel_upcoming: cancelUpcoming === true,
  });
  if (error?.code === "55006") {
    return { ok: false, error: (await getT()).errors.patientNewAppointments };
  }
  if (error?.code === "55000") {
    return { ok: false, error: (await getT()).errors.patientPartnerAppointment };
  }
  if (error?.code === "42501") return { ok: false, error: (await getT()).errors.patientDeleted };
  if (error) {
    console.error("delete_my_patient failed", error.code, error.message);
    return { ok: false, error: (await getT()).common.serverUnreachable };
  }
  return { ok: true, data: null };
}

/** Ids of my deleted patients, so this device can forget their names too. */
export async function listDeletedPatients(): Promise<ActionResult<string[]>> {
  await requireUser();
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.from("deleted_patients").select("patient_id");
  if (error) return { ok: false, error: (await getT()).common.serverUnreachable };
  return { ok: true, data: (data ?? []).map((r) => r.patient_id as string) };
}
