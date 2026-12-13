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

function fail(error: DbError | null | undefined, myName?: string): { ok: false; error: string } {
  const { gridMin, minDurationMin, maxDurationMin, titleMaxLength } = appConfig.appointment;
  return { ok: false, error: friendlyError(error ?? {}, { gridMin, minDurationMin, maxDurationMin, titleMaxLength }, myName) };
}

/** My display name (so error messages can say "you" instead of my own name). */
async function myDisplayName(supabase: Awaited<ReturnType<typeof createSupabaseServerClient>>, userId: string) {
  const { data } = await supabase.from("profiles").select("display_name").eq("user_id", userId).single();
  return data?.display_name as string | undefined;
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

  const [members, availability, appointments, titles] = await Promise.all([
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
    // Titles only of the appointments I'm in (the database won't give out others).
    supabase.rpc("my_appointment_titles", { p_from: from, p_to: to }),
  ]);
  if (members.error || availability.error || appointments.error || titles.error) {
    return fail(members.error ?? availability.error ?? appointments.error ?? titles.error);
  }
  const titleOf = new Map((titles.data as { appointment_id: string; title: string }[]).map((t) => [t.appointment_id, t.title]));

  const ids = members.data.map((m) => m.user_id as string);
  // People in my appointments who aren't in my calendar now (a former partner, on past ones).
  const otherIds = [
    ...new Set(
      (appointments.data as unknown as { appointment_participants: { user_id: string }[] }[])
        .flatMap((a) => a.appointment_participants.map((p) => p.user_id))
        .filter((id) => !ids.includes(id)),
    ),
  ];
  const { data: profiles, error } = await supabase
    .from("profiles")
    .select("user_id, first_name, last_name")
    .in("user_id", [...ids, ...otherIds]);
  if (error) return fail(error);
  const profileOf = (id: string) => profiles.find((p) => p.user_id === id);
  const nameOf = (id: string) => (profileOf(id)?.first_name as string | undefined) ?? "";
  const person = (id: string) => {
    const p = profileOf(id);
    return { id, name: nameOf(id), fullName: p ? `${p.first_name} ${p.last_name}`.trim() : "" };
  };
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
      me: person(user.id),
      partner: partnerId ? person(partnerId) : null,
      others: otherIds.map(person),
      availability: availability.data.flatMap((a) => {
        const r = parseTstzRange(String(a.during));
        return r ? [{ userId: a.user_id as string, ...r }] : [];
      }),
      appointments: rows.map((r): Appointment => {
        // An appointment I'm not in (my partner's own): I only need to know the time is taken.
        const mine = r.appointment_participants.some((p) => p.user_id === user.id);
        return {
          id: r.id,
          kind: r.kind,
          ownerUserId: r.owner_user_id,
          patientId: mine ? r.patient_id : null,
          patientCode: mine ? (r.patients?.code ?? null) : null,
          title: mine ? (titleOf.get(r.id) ?? null) : null,
          start: r.starts_at,
          end: r.ends_at,
          participants: r.appointment_participants.map((p) => ({
            userId: p.user_id,
            role: (p.workspace_roles?.key === "assistant" ? "assistant" : "main") as Role,
          })),
        };
      }),
    },
  };
}

/** All patient codes in my workspace (mine and my partner's). Codes only. */
export async function listPatientCodes(): Promise<ActionResult<PatientCode[]>> {
  const user = await requireUser();
  const supabase = await createSupabaseServerClient();
  // Only my current calendar's patients: a former partner's codes stay readable on our past
  // appointments (migration 14), but they are not offered for new bookings.
  const { data: member, error: memberError } = await supabase
    .from("workspace_members")
    .select("workspace_id")
    .eq("user_id", user.id)
    .eq("status", "active")
    .single();
  if (memberError) return fail(memberError);
  const { data, error } = await supabase
    .from("patients")
    .select("id, code, owner_user_id")
    .eq("workspace_id", member.workspace_id)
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

const title = z.string().trim().min(1).max(appConfig.appointment.titleMaxLength);

const createInput = z.discriminatedUnion("kind", [
  z.object({
    kind: z.literal("patient"),
    start: isoTime,
    end: isoTime,
    myRole: z.enum(["main", "assistant"]),
    withPartner: z.boolean(),
    /** null = make a new patient code */
    patientId: z.uuid().nullable(),
    /** The procedure, e.g. "Composite filling". Never a patient's name. */
    title,
    /** Optional: one of MY courses (personal; my partner's link is their own). */
    courseId: z.uuid().nullable().optional(),
  }),
]);
export type CreateAppointmentInput = z.infer<typeof createInput>;

/** Who isn't free for a patient booking. `partner` is their name when they aren't free. */
export type NotFree = { me: boolean; partner: string | null };
export type CreateResult =
  | { ok: true; data: { appointmentId: string; patient: PatientCode | null } }
  | { ok: false; error: string; notFree?: NotFree };

/**
 * Books an appointment. For a patient appointment, returns the patient's code.
 * A normal booking needs everyone in it to be free. Before booking we check who isn't,
 * so the screen can offer the right choice:
 *   - I'm not free: pick another time (or add an open slot first).
 *   - only my partner isn't free: ask them, pick another time, or book without them.
 * No private bookings for now (2026-12-12, user's decision); the database still supports them.
 */
export async function createAppointment(input: CreateAppointmentInput): Promise<CreateResult> {
  const parsed = createInput.safeParse(input);
  if (!parsed.success) return { ok: false, error: BAD_INPUT };
  const v = parsed.data;
  const user = await requireUser();
  const supabase = await createSupabaseServerClient();

  const notFree = await whoIsNotFree(supabase, user.id, v);
  if (notFree.me) return { ok: false, notFree, error: "You have no open slot at this time." };
  if (notFree.partner) {
    return {
      ok: false,
      notFree,
      error: `${notFree.partner} has no open slot at that time. Ask them to open one, pick another time, or book without them.`,
    };
  }

  const { data: appointmentId, error } = await supabase.rpc("create_appointment", {
    p_kind: v.kind,
    p_start: v.start,
    p_end: v.end,
    p_my_role: v.myRole,
    p_patient_id: v.patientId,
    p_with_partner: v.withPartner,
    p_title: v.title,
    p_private: false,
  });
  if (error) return fail(error, await myDisplayName(supabase, user.id));

  // My course for it (stage D2). The booking stands even if this fails; the course can be set later.
  if (v.courseId) {
    const linked = await supabase.rpc("set_appointment_course", { p_appointment_id: appointmentId, p_course_id: v.courseId });
    if (linked.error) console.error("set_appointment_course failed", linked.error.code, linked.error.message);
  }

  let patient: PatientCode | null = null;
  const { data } = await supabase
    .from("appointments")
    .select("patients(id, code, owner_user_id)")
    .eq("id", appointmentId)
    .single();
  const p = (data as unknown as { patients: { id: string; code: string; owner_user_id: string } | null } | null)
    ?.patients;
  if (p) patient = { id: p.id, code: p.code, ownerUserId: p.owner_user_id };
  return { ok: true, data: { appointmentId: String(appointmentId), patient } };
}

/** Procedures I've used before, most used first (suggestions for the title field). */
export async function listPastTitles(): Promise<ActionResult<string[]>> {
  await requireUser();
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.rpc("my_past_titles");
  if (error) return fail(error);
  return { ok: true, data: (data as { title: string }[]).map((r) => r.title) };
}

/** Change an appointment's title (any participant). */
export async function renameAppointment(id: string, newTitle: string): Promise<ActionResult> {
  const parsedTitle = title.safeParse(newTitle);
  if (!z.uuid().safeParse(id).success || !parsedTitle.success) return { ok: false, error: BAD_INPUT };
  await requireUser();
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.rpc("rename_appointment", { p_id: id, p_title: parsedTitle.data });
  return error ? fail(error) : { ok: true, data: null };
}

/** Checks whether I and (if booked too) my partner have marked the whole time as free. */
async function whoIsNotFree(
  supabase: Awaited<ReturnType<typeof createSupabaseServerClient>>,
  meId: string,
  v: { start: string; end: string; myRole: Role; withPartner: boolean },
): Promise<NotFree> {
  const { data: members } = await supabase.from("workspace_members").select("user_id").eq("status", "active");
  const partnerId = (members ?? []).map((m) => m.user_id as string).find((id) => id !== meId) ?? null;
  const partnerIncluded = partnerId !== null && (v.myRole === "assistant" || v.withPartner);
  const ids = partnerIncluded ? [meId, partnerId] : [meId];

  // Free-time blocks that cover the whole booking.
  const { data: covering } = await supabase
    .from("availability")
    .select("user_id")
    .in("user_id", ids)
    .contains("during", `[${v.start},${v.end})`);
  const free = new Set((covering ?? []).map((a) => a.user_id as string));

  let partnerName: string | null = null;
  if (partnerIncluded && !free.has(partnerId)) {
    const { data } = await supabase.from("profiles").select("display_name").eq("user_id", partnerId).single();
    partnerName = (data?.display_name as string | undefined) ?? "Your partner";
  }
  return { me: !free.has(meId), partner: partnerName };
}

/** Move or resize (drag on the calendar, or new times in the form). */
export async function moveAppointment(id: string, start: string, end: string): Promise<ActionResult> {
  if (!z.uuid().safeParse(id).success || !timeRange.safeParse({ start, end }).success) {
    return { ok: false, error: BAD_INPUT };
  }
  const user = await requireUser();
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.rpc("move_appointment", { p_id: id, p_start: start, p_end: end });
  return error ? fail(error, await myDisplayName(supabase, user.id)) : { ok: true, data: null };
}

export async function cancelAppointment(id: string): Promise<ActionResult> {
  if (!z.uuid().safeParse(id).success) return { ok: false, error: BAD_INPUT };
  await requireUser();
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.rpc("cancel_appointment", { p_id: id });
  return error ? fail(error) : { ok: true, data: null };
}
