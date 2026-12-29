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
  /** Counted from a past appointment (deleting it sends the appointment back to review). */
  fromAppointment: boolean;
  /** That appointment (codes only), or null when logged by hand. */
  appointment: LoggedAppointment | null;
  /** O2: logged on this device while offline, not sent yet (it counts already; it can't be deleted yet). */
  waiting?: boolean;
};

export type LoggedAppointment = { id: string; start: string; end: string; patientId: string | null; patientCode: string | null };

/**
 * One of my past appointments waiting for review (stage D2): not counted, not skipped.
 * Codes only: the browser adds the patient's name from this device.
 */
export type ReviewItem = {
  appointmentId: string;
  start: string;
  end: string;
  /** The procedure booked, or null for old appointments without one. */
  title: string | null;
  myRole: Role;
  patientId: string | null;
  patientCode: string | null;
  /** The course I linked to this appointment when booking or editing it, if any. */
  courseId: string | null;
};

/** Everything the Courses pages need, loaded in one go. */
export type CoursesData = {
  courses: Course[];
  requirements: Requirement[];
  logs: LogEntry[];
  /** My past appointments waiting for review, oldest first. */
  toReview: ReviewItem[];
  /** My upcoming appointments from now to the end of this week, soonest first. */
  planned: ReviewItem[];
};

/** Values the Courses screens need from the central config (passed down from the server). */
export type CoursesSettings = {
  nameMaxLength: number;
  procedureMaxLength: number;
  maxRequiredCount: number;
  doneAtPercent: number;
  /** How many requirement colors there are (they repeat after that). */
  requirementColors: number;
  /** "YYYY-MM-DD" today in the calendar's time zone (the latest date a procedure can be logged on). */
  today: string;
  formatLocale: string;
  timeZone: string;
};
