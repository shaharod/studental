/**
 * The My Patients list (redesign 2): each patient's coming and last visit, the order, and the filter.
 * Pure functions (no screen, no server), so they are unit-tested.
 */
import { formatAs, formatDay, formatTime, type FormatOptions } from "@/lib/i18n/format";
import { DateTime } from "luxon";

type Visit = { start: string; end: string; title: string | null };

/** The coming visit (or the one going on now), and the last one that ended. */
export type VisitSummary = { next: Visit | null; last: Visit | null };

/** From a patient's visits, in any order. */
export function summarizeVisits(visits: Visit[], now: string): VisitSummary {
  const at = Date.parse(now);
  const sorted = [...visits].sort((a, b) => Date.parse(a.start) - Date.parse(b.start));
  return {
    next: sorted.find((v) => Date.parse(v.end) > at) ?? null,
    last: sorted.filter((v) => Date.parse(v.end) <= at).at(-1) ?? null,
  };
}

/** The filter's choices, in the menu's order. */
export const PATIENT_FILTERS = ["all", "coming", "noName", "noPhone"] as const;
export type PatientFilter = (typeof PATIENT_FILTERS)[number];

export type ListPatient = {
  patientId: string;
  code: string;
  name: string;
  phone: string;
  /** null = the visits aren't known (still loading, or they couldn't be loaded). */
  visits: VisitSummary | null;
};

/** A coming visit first, the soonest on top; then everyone else in the order given (newest patient first). */
export function sortPatients<P extends Pick<ListPatient, "visits">>(patients: P[]): P[] {
  const at = (p: P) => (p.visits?.next ? Date.parse(p.visits.next.start) : Infinity);
  return patients
    .map((p, i) => ({ p, i, at: at(p) }))
    .sort((a, b) => (a.at === b.at ? a.i - b.i : a.at - b.at))
    .map((x) => x.p);
}

export function inFilter(p: ListPatient, filter: PatientFilter): boolean {
  switch (filter) {
    case "all":
      return true;
    case "coming":
      return !!p.visits?.next;
    case "noName":
      return !p.name;
    case "noPhone":
      return !p.phone;
  }
}

/** The typed text is part of the code, the name or the phone. */
export function matchesSearch(p: ListPatient, query: string): boolean {
  const q = query.trim().toLocaleLowerCase();
  return !q || [p.code, p.name, p.phone].some((v) => v.toLocaleLowerCase().includes(q));
}

/** The words at the end of a row: "Today 06:00", "Wed 30 Dec 12:30"; a past visit only its day, "Mon 28 Dec" (with the year when it isn't this year). */
export function visitPill(
  v: VisitSummary | null,
  now: string,
  o: FormatOptions,
  today: string,
): { text: string; coming: boolean } | null {
  const isToday = (iso: string) =>
    DateTime.fromISO(iso, { zone: o.timeZone }).hasSame(DateTime.fromISO(now, { zone: o.timeZone }), "day");
  // A coming visit is near: no year, also in December for January.
  if (v?.next) return { text: `${isToday(v.next.start) ? today : formatAs("day", v.next.start, o)} ${formatTime(v.next.start, o)}`, coming: true };
  if (v?.last) return { text: isToday(v.last.start) ? today : formatDay(v.last.start, now, o), coming: false };
  return null;
}
