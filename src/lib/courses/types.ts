/**
 * Shapes for the Courses part. Personal data: only I see my courses,
 * requirements and logged procedures. No patients here.
 */
import type { Role } from "@/lib/calendar/types";

export type Course = { id: string; name: string; archived: boolean; createdAt: string };

export type Requirement = {
  id: string;
  courseId: string;
  /** The procedure ("Composite filling"). */
  procedure: string;
  requiredCount: number;
  /** The role a procedure must be done in to count. */
  countsAs: Role | "either";
};

/** One procedure I did. */
export type LogEntry = {
  id: string;
  requirementId: string;
  /** "YYYY-MM-DD", in the calendar's time zone. */
  performedOn: string;
  role: Role;
};

/** Everything the Courses pages need, loaded in one go. */
export type CoursesData = { courses: Course[]; requirements: Requirement[]; logs: LogEntry[] };

/** Values the Courses screens need from the central config (passed down from the server). */
export type CoursesSettings = {
  nameMaxLength: number;
  procedureMaxLength: number;
  maxRequiredCount: number;
  doneAtPercent: number;
  recentLogCount: number;
  /** "YYYY-MM-DD" today in the calendar's time zone (the latest date a procedure can be logged on). */
  today: string;
  formatLocale: string;
};
