"use server";
/**
 * Server actions for Courses (stage D1): my courses, their requirements and the
 * procedures I logged. Personal data: row-level security lets me see and change only
 * my own rows; the database also checks names, counts, roles and dates (migration 10).
 * Here we check the input's shape and turn database errors into plain sentences.
 */
import { DateTime } from "luxon";
import { REQUIRED_MISSING } from "@/lib/form-messages";
import { z } from "@/lib/zod";
import { appConfig } from "@/config/app.config";
import type { ActionResult } from "@/lib/calendar/types";
import type { Course, CoursesData, LogEntry, LoggedAppointment, Requirement, ReviewItem } from "@/lib/courses/types";
import { requireUser } from "@/server/auth/session";
import { createSupabaseServerClient } from "@/server/supabase/server-client";
import { NO_LINKS_MESSAGE } from "@/lib/text/no-links";

const FAILED = "Couldn't reach the server. Please try again.";
const GONE = "This was deleted (maybe on another device). Reload the page.";

type DbError = { code?: string; message?: string };

/** A database error as a sentence for the user. */
function fail(error: DbError | null | undefined): { ok: false; error: string } {
  const msg = error?.message ?? "";
  const { nameMaxLength, maxRequiredCount } = appConfig.courses;
  const { titleMaxLength } = appConfig.appointment;
  if (error?.code === "22023") {
    if (msg.includes("course name is required")) return { ok: false, error: REQUIRED_MISSING };
    if (msg.includes("course name is too long")) return { ok: false, error: `The course name can be at most ${nameMaxLength} characters.` };
    if (msg.includes("procedure is required")) return { ok: false, error: REQUIRED_MISSING };
    if (msg.includes("web addresses are not allowed")) return { ok: false, error: NO_LINKS_MESSAGE };
    if (msg.includes("procedure is too long")) return { ok: false, error: `The procedure can be at most ${titleMaxLength} characters.` };
    if (msg.includes("count can be at most")) return { ok: false, error: `The number can be at most ${maxRequiredCount}.` };
    if (msg.includes("future")) return { ok: false, error: "The date can't be in the future." };
  }
  if (error?.code === "23514") {
    if (msg.includes("other role")) {
      return { ok: false, error: "Some procedures you logged were in the other role. Delete them first, or keep \"Main or assistant\"." };
    }
    if (msg.includes("counts only as")) return { ok: false, error: "This requirement doesn't count in that role." };
  }
  if (error?.code === "23503") return { ok: false, error: GONE };
  if (error) console.error("courses action failed", error.code, error.message);
  return { ok: false, error: FAILED };
}

const id = z.uuid();
const role = z.enum(["main", "assistant"]);
const countsAs = z.enum(["main", "assistant", "either"]);
const text = z.string().max(500);
const date = z.iso.date();

// ---------------------------------------------------------------------------
// Reading
// ---------------------------------------------------------------------------

/** All my courses, requirements and logged procedures (the database gives only mine). */
export async function getCoursesData(): Promise<ActionResult<CoursesData>> {
  const user = await requireUser();
  const supabase = await createSupabaseServerClient();
  const now = new Date().toISOString();
  const weekEnd = endOfThisWeek();
  const [courses, requirements, logs, toReview, upcoming, titles, links] = await Promise.all([
    supabase.from("courses").select("id, name, archived, created_at").order("created_at"),
    supabase.from("requirements").select("id, course_id, procedure, required_count, counts_as").order("created_at"),
    supabase
      .from("log_entries")
      .select("id, requirement_id, performed_on, role, appointment_id")
      .order("performed_on", { ascending: false })
      .order("created_at", { ascending: false }),
    supabase.rpc("my_appointments_to_review"),
    // This week's plan: my upcoming patient appointments until the end of the week.
    supabase
      .from("appointments")
      .select("id, starts_at, ends_at, patient_id, patients(code), appointment_participants!inner(user_id, workspace_roles(key))")
      .eq("appointment_participants.user_id", user.id)
      .eq("kind", "patient")
      .eq("status", "scheduled")
      .gt("ends_at", now)
      .lt("starts_at", weekEnd)
      .order("starts_at"),
    supabase.rpc("my_appointment_titles", { p_from: now, p_to: weekEnd }),
    supabase.from("appointment_courses").select("appointment_id, course_id"),
  ]);
  const failed = courses.error ?? requirements.error ?? logs.error ?? toReview.error ?? upcoming.error ?? titles.error ?? links.error;
  if (failed || !courses.data || !requirements.data || !logs.data) return fail(failed);
  // The appointments my counted logs came from (time and patient code; names stay on my devices).
  const loggedIds = logs.data.map((l) => l.appointment_id as string | null).filter((x): x is string => x !== null);
  const logged = new Map<string, LoggedAppointment>();
  if (loggedIds.length > 0) {
    const { data: rows, error: loggedError } = await supabase
      .from("appointments")
      .select("id, starts_at, ends_at, patient_id, patients(code)")
      .in("id", loggedIds);
    if (loggedError) return fail(loggedError);
    for (const a of rows as unknown as { id: string; starts_at: string; ends_at: string; patient_id: string | null; patients: { code: string } | null }[]) {
      logged.set(a.id, { id: a.id, start: a.starts_at, end: a.ends_at, patientId: a.patient_id, patientCode: a.patients?.code ?? null });
    }
  }
  const titleOf = new Map((titles.data as { appointment_id: string; title: string }[]).map((t) => [t.appointment_id, t.title]));
  const courseOf = new Map((links.data ?? []).map((l) => [l.appointment_id as string, l.course_id as string]));
  type UpcomingRow = {
    id: string;
    starts_at: string;
    ends_at: string;
    patient_id: string | null;
    patients: { code: string } | null;
    appointment_participants: { user_id: string; workspace_roles: { key: string } | null }[];
  };
  type ReviewRow = {
    appointment_id: string;
    starts_at: string;
    ends_at: string;
    title: string | null;
    my_role: string;
    patient_id: string | null;
    patient_code: string | null;
    course_id: string | null;
  };
  return {
    ok: true,
    data: {
      courses: courses.data.map(
        (c): Course => ({ id: c.id, name: c.name, archived: c.archived, createdAt: c.created_at }),
      ),
      requirements: requirements.data.map(
        (r): Requirement => ({
          id: r.id,
          courseId: r.course_id,
          procedure: r.procedure,
          requiredCount: r.required_count,
          countsAs: r.counts_as,
        }),
      ),
      logs: logs.data.map(
        (l): LogEntry => ({
          id: l.id,
          requirementId: l.requirement_id,
          performedOn: l.performed_on,
          role: l.role,
          fromAppointment: l.appointment_id !== null,
          appointment: l.appointment_id ? (logged.get(l.appointment_id) ?? null) : null,
        }),
      ),
      toReview: (toReview.data as ReviewRow[]).map(
        (a): ReviewItem => ({
          appointmentId: a.appointment_id,
          start: a.starts_at,
          end: a.ends_at,
          title: a.title,
          myRole: a.my_role === "assistant" ? "assistant" : "main",
          patientId: a.patient_id,
          patientCode: a.patient_code,
          courseId: a.course_id,
        }),
      ),
      planned: (upcoming.data as unknown as UpcomingRow[]).map(
        (a): ReviewItem => ({
          appointmentId: a.id,
          start: a.starts_at,
          end: a.ends_at,
          title: titleOf.get(a.id) ?? null,
          myRole: a.appointment_participants[0]?.workspace_roles?.key === "assistant" ? "assistant" : "main",
          patientId: a.patient_id,
          patientCode: a.patients?.code ?? null,
          courseId: courseOf.get(a.id) ?? null,
        }),
      ),
    },
  };
}

/** The start of next week (the calendar's week start, in its time zone), as an ISO time. */
function endOfThisWeek(): string {
  const { timeZone, weekStart } = appConfig.calendar;
  const today = DateTime.now().setZone(timeZone).startOf("day");
  const daysLeft = (weekStart - (today.weekday % 7) + 7) % 7 || 7; // luxon: 1 = Monday … 7 = Sunday
  return today.plus({ days: daysLeft }).toISO()!;
}

// ---------------------------------------------------------------------------
// Courses
// ---------------------------------------------------------------------------

/** A new course. Returns its id. */
export async function addCourse(name: string): Promise<ActionResult<string>> {
  if (!text.safeParse(name).success) return fail({ code: "22023", message: "a course name is too long" });
  await requireUser();
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.from("courses").insert({ name }).select("id").single();
  if (error) return fail(error);
  return { ok: true, data: data.id as string };
}

export async function renameCourse(courseId: string, name: string): Promise<ActionResult> {
  if (!id.safeParse(courseId).success || !text.safeParse(name).success) return fail(null);
  return updateOne("courses", courseId, { name });
}

/** Archived courses move to the bottom of My Courses; nothing is deleted. */
export async function setCourseArchived(courseId: string, archived: boolean): Promise<ActionResult> {
  if (!id.safeParse(courseId).success) return fail(null);
  return updateOne("courses", courseId, { archived: archived === true });
}

/** Deletes the course with its requirements and logged procedures. */
export async function deleteCourse(courseId: string): Promise<ActionResult> {
  if (!id.safeParse(courseId).success) return fail(null);
  return deleteOne("courses", courseId);
}

// ---------------------------------------------------------------------------
// Requirements
// ---------------------------------------------------------------------------

type RequirementInput = { procedure: string; requiredCount: number; countsAs: Requirement["countsAs"] };
const requirementInput = z.object({
  procedure: text,
  requiredCount: z.number().int().positive(),
  countsAs,
});

export async function addRequirement(courseId: string, input: RequirementInput): Promise<ActionResult> {
  const parsed = requirementInput.safeParse(input);
  if (!id.safeParse(courseId).success || !parsed.success) return fail(null);
  await requireUser();
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.from("requirements").insert({
    course_id: courseId,
    procedure: parsed.data.procedure,
    required_count: parsed.data.requiredCount,
    counts_as: parsed.data.countsAs,
  });
  return error ? fail(error) : { ok: true, data: null };
}

export async function updateRequirement(requirementId: string, input: RequirementInput): Promise<ActionResult> {
  const parsed = requirementInput.safeParse(input);
  if (!id.safeParse(requirementId).success || !parsed.success) return fail(null);
  return updateOne("requirements", requirementId, {
    procedure: parsed.data.procedure,
    required_count: parsed.data.requiredCount,
    counts_as: parsed.data.countsAs,
  });
}

/** Deletes the requirement with its logged procedures. */
export async function deleteRequirement(requirementId: string): Promise<ActionResult> {
  if (!id.safeParse(requirementId).success) return fail(null);
  return deleteOne("requirements", requirementId);
}

// ---------------------------------------------------------------------------
// Logged procedures
// ---------------------------------------------------------------------------

/**
 * One procedure I did, for a requirement.
 * `entryId` (offline changes, O2): the entry's id made on the device. Sending the same entry
 * again (the first answer was lost on the way) is not an error and logs nothing twice.
 */
export async function logProcedure(
  requirementId: string,
  performedOn: string,
  asRole: "main" | "assistant",
  entryId?: string,
): Promise<ActionResult> {
  if (
    !id.safeParse(requirementId).success ||
    !date.safeParse(performedOn).success ||
    !role.safeParse(asRole).success ||
    (entryId !== undefined && !id.safeParse(entryId).success)
  ) {
    return fail(null);
  }
  await requireUser();
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase
    .from("log_entries")
    .insert({ ...(entryId ? { id: entryId } : {}), requirement_id: requirementId, performed_on: performedOn, role: asRole });
  if (error?.code === "23505" && entryId) {
    // Already saved by an earlier send: it's mine if I can see it (row-level security).
    const { data } = await supabase.from("log_entries").select("id").eq("id", entryId).maybeSingle();
    if (data) return { ok: true, data: null };
  }
  return error ? fail(error) : { ok: true, data: null };
}

// ---------------------------------------------------------------------------
// Past appointments waiting for review (stage D2)
// ---------------------------------------------------------------------------

/** Count one of my past appointments towards a requirement (its date and my role come from the appointment). */
export async function countAppointment(appointmentId: string, requirementId: string): Promise<ActionResult> {
  if (!id.safeParse(appointmentId).success || !id.safeParse(requirementId).success) return fail(null);
  await requireUser();
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.rpc("count_appointment", { p_appointment_id: appointmentId, p_requirement_id: requirementId });
  if (error?.code === "23505" || error?.code === "42501") {
    return { ok: false, error: "This appointment was already counted or changed (maybe on another device). Reload the page." };
  }
  return error ? fail(error) : { ok: true, data: null };
}

/** Don't count this past appointment; it won't be offered again. */
export async function skipAppointment(appointmentId: string): Promise<ActionResult> {
  if (!id.safeParse(appointmentId).success) return fail(null);
  await requireUser();
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.rpc("skip_appointment", { p_appointment_id: appointmentId });
  if (error?.code === "42501") return { ok: false, error: "This appointment was cancelled or changed. Reload the page." };
  return error ? fail(error) : { ok: true, data: null };
}

// ---------------------------------------------------------------------------
// A course per appointment (mine only), chosen in the calendar
// ---------------------------------------------------------------------------

/** One of my active courses, for the calendar's Course drop-down, with its procedures (suggestions). */
export type CourseChoice = { id: string; name: string; procedures: string[] };

export async function listCourseChoices(): Promise<ActionResult<CourseChoice[]>> {
  await requireUser();
  const supabase = await createSupabaseServerClient();
  const [courses, requirements] = await Promise.all([
    supabase.from("courses").select("id, name").eq("archived", false).order("created_at"),
    supabase.from("requirements").select("course_id, procedure").order("created_at"),
  ]);
  if (courses.error || requirements.error) return fail(courses.error ?? requirements.error);
  return {
    ok: true,
    data: courses.data.map((c) => ({
      id: c.id as string,
      name: c.name as string,
      procedures: requirements.data.filter((r) => r.course_id === c.id).map((r) => r.procedure as string),
    })),
  };
}

/** My course for this appointment (null = none). */
export async function getAppointmentCourse(appointmentId: string): Promise<ActionResult<string | null>> {
  if (!id.safeParse(appointmentId).success) return fail(null);
  await requireUser();
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("appointment_courses")
    .select("course_id")
    .eq("appointment_id", appointmentId)
    .maybeSingle();
  if (error) return fail(error);
  return { ok: true, data: (data?.course_id as string | undefined) ?? null };
}

/** Link my course to an appointment I'm in (null = no course). My partner's link is their own. */
export async function setAppointmentCourse(appointmentId: string, courseId: string | null): Promise<ActionResult> {
  if (!id.safeParse(appointmentId).success || (courseId !== null && !id.safeParse(courseId).success)) return fail(null);
  await requireUser();
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.rpc("set_appointment_course", { p_appointment_id: appointmentId, p_course_id: courseId });
  if (error?.code === "42501") return { ok: false, error: "This appointment was cancelled or changed. Reload the page." };
  return error ? fail(error) : { ok: true, data: null };
}

export async function deleteLogEntry(entryId: string): Promise<ActionResult> {
  if (!id.safeParse(entryId).success) return fail(null);
  return deleteOne("log_entries", entryId);
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

type Table = "courses" | "requirements" | "log_entries";

/** Update one of my rows; a row that isn't there (deleted elsewhere) says so. */
async function updateOne(table: Table, rowId: string, values: Record<string, unknown>): Promise<ActionResult> {
  await requireUser();
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.from(table).update(values).eq("id", rowId).select("id");
  if (error) return fail(error);
  if (data.length === 0) return { ok: false, error: GONE };
  return { ok: true, data: null };
}

async function deleteOne(table: Table, rowId: string): Promise<ActionResult> {
  await requireUser();
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.from(table).delete().eq("id", rowId);
  return error ? fail(error) : { ok: true, data: null };
}
