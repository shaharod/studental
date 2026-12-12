/**
 * Past appointments waiting for review (stage D2), sorted under a course.
 *
 *   * Under a requirement: the appointment's procedure is the requirement's procedure
 *     (ignoring case and extra spaces) AND my role in it fits "counts as".
 *   * "Other procedures": appointments that match no requirement of ANY active course.
 *     They show under every active course; counting one anywhere removes it everywhere.
 *   * An appointment linked to one of my active courses (chosen when booking) shows ONLY under
 *     that course: under its matching requirement, otherwise in that course's "Other procedures".
 * Pure code (no database), so it can be tested on its own.
 */
import type { Role } from "@/lib/calendar/types";
import type { Course, CoursesData, Requirement, ReviewItem } from "./types";

/** "  Composite   Filling " -> "composite filling". */
export function sameProcedure(a: string | null, b: string): boolean {
  const norm = (s: string) => s.trim().replace(/\s+/g, " ").toLocaleLowerCase();
  return a !== null && norm(a) === norm(b);
}

/** A procedure done in this role counts for this requirement. */
export function roleFits(countsAs: Requirement["countsAs"], role: Role): boolean {
  return countsAs === "either" || countsAs === role;
}

export function matches(item: ReviewItem, requirement: Requirement): boolean {
  return sameProcedure(item.title, requirement.procedure) && roleFits(requirement.countsAs, item.myRole);
}

export type CourseReview = {
  /** Requirement id -> its matching appointments (oldest first). */
  byRequirement: Map<string, ReviewItem[]>;
  /** Appointments that match no active course's requirement. */
  other: ReviewItem[];
  /** Different appointments waiting under this course (matched + other). */
  count: number;
};

export function courseReview(course: Course, data: CoursesData): CourseReview {
  return sortUnder(course, data, data.toReview);
}

/**
 * My upcoming appointments this week that belong to this course: linked to it, or matching one of
 * its requirements (unlinked ones that match nothing aren't shown: they'd be under every course).
 */
export function plannedThisWeek(course: Course, data: CoursesData): ReviewItem[] {
  const sorted = sortUnder(course, data, data.planned);
  const ids = new Set([...sorted.byRequirement.values()].flat().map((i) => i.appointmentId));
  return data.planned.filter((i) => ids.has(i.appointmentId) || i.courseId === course.id);
}

/** Sorts appointments under a course's requirements and its "Other procedures" (rules at the top). */
function sortUnder(course: Course, data: CoursesData, items: ReviewItem[]): CourseReview {
  const own = data.requirements.filter((r) => r.courseId === course.id);
  const activeCourseIds = new Set(data.courses.filter((c) => !c.archived).map((c) => c.id));
  const active = data.requirements.filter((r) => activeCourseIds.has(r.courseId) || r.courseId === course.id);

  // Linked to an active course: only that course sees it. Otherwise (no link, or the course is
  // archived): every course may.
  const linkedElsewhere = (item: ReviewItem) =>
    item.courseId !== null && item.courseId !== course.id && activeCourseIds.has(item.courseId);
  const linkedHere = (item: ReviewItem) => item.courseId === course.id;
  const mine = items.filter((item) => !linkedElsewhere(item));

  const byRequirement = new Map(own.map((r) => [r.id, mine.filter((item) => matches(item, r))]));
  const other = mine.filter((item) =>
    linkedHere(item) ? !own.some((r) => matches(item, r)) : !active.some((r) => matches(item, r)),
  );
  const ids = new Set([...[...byRequirement.values()].flat(), ...other].map((i) => i.appointmentId));
  return { byRequirement, other, count: ids.size };
}

/** Course id -> appointments waiting for review under it (archived courses: 0). For My Courses and Home. */
export function reviewCounts(data: CoursesData): Map<string, number> {
  return new Map(data.courses.map((c) => [c.id, c.archived ? 0 : courseReview(c, data).count]));
}
