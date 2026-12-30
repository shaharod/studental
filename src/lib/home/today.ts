/**
 * The Home screen's week card: the seven days of this week, which of my appointments are on each,
 * and the next one after today when today is empty. Pure functions (no server, no browser), easy to test.
 * Codes only: the browser adds names from this device.
 */
import { DateTime } from "luxon";
import { weekOf } from "@/lib/calendar/copy-week";
import type { Appointment, CalendarData, Role } from "@/lib/calendar/types";

/** One row on the Home screen. */
export type HomeItem = {
  id: string;
  start: string;
  end: string;
  kind: Appointment["kind"];
  /** The procedure, or null (old appointments without one). */
  title: string | null;
  patientId: string | null;
  patientCode: string | null;
  myRole: Role;
  /** My own patient (I own the appointment): the name may be on this device. */
  myPatient: boolean;
  /** My partner's name when they are in it too. */
  partnerName: string | null;
};

/** What Home loads in one go: from the first day of this week to the end of the look-ahead (at least the whole week). */
export function homeRange(now: Date, timeZone: string, weekStart: number, lookaheadDays: number): { from: string; to: string } {
  const week = weekOf(now.toISOString(), timeZone, weekStart);
  const ahead = DateTime.fromJSDate(now, { zone: timeZone }).startOf("day").plus({ days: lookaheadDays + 1 });
  return { from: week.start, to: ahead.toMillis() > Date.parse(week.end) ? ahead.toISO()! : week.end };
}

/** The seven days of the week `now` is in, as local dates ("2026-12-27"), the first one = weekStart. */
export function weekDays(now: Date, timeZone: string, weekStart: number): string[] {
  const first = DateTime.fromISO(weekOf(now.toISOString(), timeZone, weekStart).start, { zone: timeZone });
  return Array.from({ length: 7 }, (_, i) => first.plus({ days: i }).toISODate()!);
}

/** The local date of a moment ("2026-12-29"). */
export function localDay(at: Date | string, timeZone: string): string {
  const dt = typeof at === "string" ? DateTime.fromISO(at, { zone: timeZone }) : DateTime.fromJSDate(at, { zone: timeZone });
  return dt.toISODate()!;
}

/** The appointments I'm in, oldest first. My partner's own appointments (I'm not in them) never show. */
export function myItems(data: CalendarData): HomeItem[] {
  return data.appointments
    .filter((a) => a.participants.some((p) => p.userId === data.me.id))
    .sort((a, b) => Date.parse(a.start) - Date.parse(b.start))
    .map((a) => {
      const me = a.participants.find((p) => p.userId === data.me.id)!;
      const other = a.participants.find((p) => p.userId !== data.me.id);
      return {
        id: a.id,
        start: a.start,
        end: a.end,
        kind: a.kind,
        title: a.title,
        patientId: a.patientId,
        patientCode: a.patientCode,
        myRole: me.role,
        myPatient: a.ownerUserId === data.me.id,
        partnerName: (other && data.partners.find((p) => p.id === other.userId)?.name) ?? null,
      };
    });
}

/** The ones on this local date (by the day they start). */
export function itemsOfDay(items: HomeItem[], day: string, timeZone: string): HomeItem[] {
  return items.filter((a) => localDay(a.start, timeZone) === day);
}

/** The first one after today (never one from earlier in the week), or null. */
export function nextAfterToday(items: HomeItem[], now: Date, timeZone: string): HomeItem | null {
  const endOfToday = DateTime.fromJSDate(now, { zone: timeZone }).endOf("day").toMillis();
  return items.find((a) => Date.parse(a.start) > endOfToday) ?? null;
}
