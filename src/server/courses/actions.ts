"use server";
/**
 * Server actions for Courses (stage D1): my courses, their requirements and the
 * procedures I logged. Personal data: row-level security lets me see and change only
 * my own rows; the database also checks names, counts, roles and dates (migration 10).
 * Here we check the input's shape and turn database errors into plain sentences.
 */
import { z } from "zod";
import { appConfig } from "@/config/app.config";
import type { ActionResult } from "@/lib/calendar/types";
import type { Course, CoursesData, LogEntry, Requirement } from "@/lib/courses/types";
import { requireUser } from "@/server/auth/session";
import { createSupabaseServerClient } from "@/server/supabase/server-client";

const FAILED = "Couldn't reach the server. Please try again.";
const GONE = "This was deleted (maybe on another device). Reload the page.";

type DbError = { code?: string; message?: string };

/** A database error as a sentence for the user. */
function fail(error: DbError | null | undefined): { ok: false; error: string } {
  const msg = error?.message ?? "";
  const { nameMaxLength, maxRequiredCount } = appConfig.courses;
  const { titleMaxLength } = appConfig.appointment;
  if (error?.code === "22023") {
    if (msg.includes("course name is required")) return { ok: false, error: "Please enter the course name." };
    if (msg.includes("course name is too long")) return { ok: false, error: `The course name can be at most ${nameMaxLength} characters.` };
    if (msg.includes("procedure is required")) return { ok: false, error: "Please enter the procedure." };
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
  await requireUser();
  const supabase = await createSupabaseServerClient();
  const [courses, requirements, logs] = await Promise.all([
    supabase.from("courses").select("id, name, archived, created_at").order("created_at"),
    supabase.from("requirements").select("id, course_id, procedure, required_count, counts_as").order("created_at"),
    supabase
      .from("log_entries")
      .select("id, requirement_id, performed_on, role")
      .order("performed_on", { ascending: false })
      .order("created_at", { ascending: false }),
  ]);
  if (courses.error || requirements.error || logs.error) return fail(courses.error ?? requirements.error ?? logs.error);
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
        (l): LogEntry => ({ id: l.id, requirementId: l.requirement_id, performedOn: l.performed_on, role: l.role }),
      ),
    },
  };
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

/** One procedure I did, for a requirement. */
export async function logProcedure(requirementId: string, performedOn: string, asRole: "main" | "assistant"): Promise<ActionResult> {
  if (!id.safeParse(requirementId).success || !date.safeParse(performedOn).success || !role.safeParse(asRole).success) {
    return fail(null);
  }
  await requireUser();
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase
    .from("log_entries")
    .insert({ requirement_id: requirementId, performed_on: performedOn, role: asRole });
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
