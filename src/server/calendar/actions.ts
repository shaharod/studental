"use server";
/**
 * Server actions for the calendar. The browser calls these like functions;
 * they run on the server, as the logged-in user (row-level security applies).
 *
 * Every change goes through the database functions in migration 3
 * (add_availability, create_appointment, move_appointment, ...), which enforce
 * all the rules. Here we only check the input's shape and translate errors.
 *
 * PRIVACY: none of these functions accepts a patient name or phone. They only
 * ever see patient ids and codes.
 */
import { z } from "zod";
import { appConfig } from "@/config/app.config";
import { friendlyError, type DbError } from "@/lib/calendar/errors";
import { parseTstzRange } from "@/lib/calendar/range";
import type { ActionResult, Appointment, CalendarData, PatientCode, Role } from "@/lib/calendar/types";
import { requireUser } from "@/server/auth/session";
import { createSupabaseServerClient } from "@/server/supabase/server-client";

const isoTime = z.iso.datetime({ offset: true });
const timeRange = z.object({ start: isoTime, end: isoTime });

const BAD_INPUT = "Please check the date and times.";

function fail(error: DbError | null | undefined): { ok: false; error: string } {
  const { gridMin, minDurationMin, maxDurationMin } = appConfig.appointment;
  return { ok: false, error: friendlyError(error ?? {}, { gridMin, minDurationMin, maxDurationMin }) };
}

// ---------------------------------------------------------------------------
// Reading
// ---------------------------------------------------------------------------

/** Everything the calendar shows between two times: people, free time, appointments. */
export async function fetchCalendar(from: string, to: string): Promise<ActionResult<CalendarData>> {
  const parsed = timeRange.safeParse({ start: from, end: to });
  if (!parsed.success) return { ok: false, error: BAD_INPUT };
  const user = await requireUser();
  const supabase = await createSupabaseServerClient();

  const [members, availability, appointments] = await Promise.all([
    supabase.from("workspace_members").select("user_id, joined_at").eq("status", "active").order("joined_at"),
    supabase.from("availability").select("user_id, during").overlaps("during", `[${from},${to})`),
    supabase
      .from("appointments")
      .select(
        "id, kind, owner_user_id, patient_id, starts_at, ends_at, patients(code), " +
          "appointment_participants(user_id, workspace_roles(key))",
      )
      .eq("status", "scheduled")
      .lt("starts_at", to)
      .gt("ends_at", from)
      .order("starts_at"),
  ]);
  if (members.error || availability.error || appointments.error) {
    return fail(members.error ?? availability.error ?? appointments.error);
  }

  const ids = members.data.map((m) => m.user_id as string);
  const { data: profiles, error } = await supabase.from("profiles").select("user_id, display_name").in("user_id", ids);
  if (error) return fail(error);
  const nameOf = (id: string) => profiles.find((p) => p.user_id === id)?.display_name ?? "";
  const partnerId = ids.find((id) => id !== user.id) ?? null;

  type Row = {
    id: string;
    kind: "patient" | "personal";
    owner_user_id: string;
    patient_id: string | null;
    starts_at: string;
    ends_at: string;
    patients: { code: string } | null;
    appointment_participants: { user_id: string; workspace_roles: { key: string } | null }[];
  };
  const rows = appointments.data as unknown as Row[];

  return {
    ok: true,
    data: {
      me: { id: user.id, name: nameOf(user.id) },
      partner: partnerId ? { id: partnerId, name: nameOf(partnerId) } : null,
      availability: availability.data.flatMap((a) => {
        const r = parseTstzRange(String(a.during));
        return r ? [{ userId: a.user_id as string, ...r }] : [];
      }),
      appointments: rows.map(
        (r): Appointment => ({
          id: r.id,
          kind: r.kind,
          ownerUserId: r.owner_user_id,
          patientId: r.patient_id,
          patientCode: r.patients?.code ?? null,
          start: r.starts_at,
          end: r.ends_at,
          participants: r.appointment_participants.map((p) => ({
            userId: p.user_id,
            role: (p.workspace_roles?.key === "assistant" ? "assistant" : "main") as Role,
          })),
        }),
      ),
    },
  };
}

/** All patient codes in my workspace (mine and my partner's). Codes only. */
export async function listPatientCodes(): Promise<ActionResult<PatientCode[]>> {
  await requireUser();
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("patients")
    .select("id, code, owner_user_id")
    .order("created_at", { ascending: false });
  if (error) return fail(error);
  return { ok: true, data: data.map((p) => ({ id: p.id, code: p.code, ownerUserId: p.owner_user_id })) };
}

// ---------------------------------------------------------------------------
// Free time
// ---------------------------------------------------------------------------

export async function addAvailability(start: string, end: string): Promise<ActionResult> {
  return rangeRpc("add_availability", start, end);
}

export async function removeAvailability(start: string, end: string): Promise<ActionResult> {
  return rangeRpc("remove_availability", start, end);
}

async function rangeRpc(fn: "add_availability" | "remove_availability", start: string, end: string): Promise<ActionResult> {
  if (!timeRange.safeParse({ start, end }).success) return { ok: false, error: BAD_INPUT };
  await requireUser();
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.rpc(fn, { p_start: start, p_end: end });
  return error ? fail(error) : { ok: true, data: null };
}

// ---------------------------------------------------------------------------
// Appointments
// ---------------------------------------------------------------------------

const createInput = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("personal"), start: isoTime, end: isoTime }),
  z.object({
    kind: z.literal("patient"),
    start: isoTime,
    end: isoTime,
    myRole: z.enum(["main", "assistant"]),
    withPartner: z.boolean(),
    /** null = make a new patient code */
    patientId: z.uuid().nullable(),
  }),
]);
export type CreateAppointmentInput = z.infer<typeof createInput>;

/** Books an appointment. For a patient appointment, returns the patient's code. */
export async function createAppointment(
  input: CreateAppointmentInput,
): Promise<ActionResult<{ appointmentId: string; patient: PatientCode | null }>> {
  const parsed = createInput.safeParse(input);
  if (!parsed.success) return { ok: false, error: BAD_INPUT };
  const v = parsed.data;
  await requireUser();
  const supabase = await createSupabaseServerClient();

  const { data: appointmentId, error } = await supabase.rpc("create_appointment", {
    p_kind: v.kind,
    p_start: v.start,
    p_end: v.end,
    ...(v.kind === "patient"
      ? { p_my_role: v.myRole, p_patient_id: v.patientId, p_with_partner: v.withPartner }
      : {}),
  });
  if (error) return fail(error);

  let patient: PatientCode | null = null;
  if (v.kind === "patient") {
    const { data } = await supabase
      .from("appointments")
      .select("patients(id, code, owner_user_id)")
      .eq("id", appointmentId)
      .single();
    const p = (data as unknown as { patients: { id: string; code: string; owner_user_id: string } | null } | null)
      ?.patients;
    if (p) patient = { id: p.id, code: p.code, ownerUserId: p.owner_user_id };
  }
  return { ok: true, data: { appointmentId: String(appointmentId), patient } };
}

/** Move or resize (drag on the calendar, or new times in the form). */
export async function moveAppointment(id: string, start: string, end: string): Promise<ActionResult> {
  if (!z.uuid().safeParse(id).success || !timeRange.safeParse({ start, end }).success) {
    return { ok: false, error: BAD_INPUT };
  }
  await requireUser();
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.rpc("move_appointment", { p_id: id, p_start: start, p_end: end });
  return error ? fail(error) : { ok: true, data: null };
}

export async function cancelAppointment(id: string): Promise<ActionResult> {
  if (!z.uuid().safeParse(id).success) return { ok: false, error: BAD_INPUT };
  await requireUser();
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.rpc("cancel_appointment", { p_id: id });
  return error ? fail(error) : { ok: true, data: null };
}
