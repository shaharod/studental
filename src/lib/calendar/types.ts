/**
 * Shapes shared by the server (which loads calendar data) and the browser
 * (which draws it). There are no patient names or phones here: only codes.
 */

export type Role = "main" | "assistant";
export type Person = { id: string; name: string };

export type AvailabilityBlock = { userId: string; start: string; end: string }; // ISO times

export type Appointment = {
  id: string;
  kind: "patient" | "personal";
  ownerUserId: string;
  patientId: string | null;
  patientCode: string | null;
  start: string;
  end: string;
  participants: { userId: string; role: Role }[];
};

export type CalendarData = {
  me: Person;
  partner: Person | null;
  availability: AvailabilityBlock[];
  /** Scheduled (not cancelled) appointments in the requested range. */
  appointments: Appointment[];
};

/** A patient code known to the server, in my workspace. */
export type PatientCode = { id: string; code: string; ownerUserId: string };

/** Values the calendar screen needs from the central config (passed down from the server). */
export type CalendarSettings = {
  timeZone: string;
  locale: "he" | "en";
  weekStart: number;
  dayStart: string;
  dayEnd: string;
  gridMin: number;
  defaultDurationMin: number;
  minDurationMin: number;
  maxDurationMin: number;
  dayViewBelowPx: number;
  longPressMs: number;
  refreshSec: number;
  localDbName: string;
  backupFilePrefix: string;
};

/** What every calendar server action answers. */
export type ActionResult<T = null> = { ok: true; data: T } | { ok: false; error: string };
