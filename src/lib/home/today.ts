/**
 * The Home screen's "Today" part: which of my appointments are today, and the next one
 * after today when there are none. Pure functions (no server, no browser), easy to test.
 * Codes only: the browser adds names and phones from this device.
 */
import { DateTime } from "luxon";
import type { Appointment, CalendarData, Role } from "@/lib/calendar/types";

/** One row on the Home screen. */
export type TodayItem = {
  id: string;
  start: string;
  end: string;
  kind: Appointment["kind"];
  /** The procedure, or null (old appointments without one). */
  title: string | null;
  patientId: string | null;
  patientCode: string | null;
  myRole: Role;
  /** My own patient (I own the appointment): the name may be on this device, and it has a patient page. */
  myPatient: boolean;
  /** My partner's name when they are in it too. */
  partnerName: string | null;
};

/** From the start of today (in the zone) to the end of the look-ahead, to load in one go. */
export function homeRange(now: Date, timeZone: string, lookaheadDays: number): { from: string; to: string } {
  const day = DateTime.fromJSDate(now, { zone: timeZone }).startOf("day");
  return { from: day.toISO()!, to: day.plus({ days: lookaheadDays + 1 }).toISO()! };
}

/**
 * Today's appointments I'm in (oldest first), and, only when there are none, the first one
 * after today. My partner's own appointments (I'm not in them) never show.
 */
export function splitToday(
  data: CalendarData,
  now: Date,
  timeZone: string,
): { today: TodayItem[]; next: TodayItem | null } {
  const endOfToday = DateTime.fromJSDate(now, { zone: timeZone }).endOf("day").toMillis();
  const mine = data.appointments
    .filter((a) => a.participants.some((p) => p.userId === data.me.id))
    .sort((a, b) => Date.parse(a.start) - Date.parse(b.start))
    .map((a): TodayItem => {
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
  const today = mine.filter((a) => Date.parse(a.start) <= endOfToday);
  const next = today.length === 0 ? (mine.find((a) => Date.parse(a.start) > endOfToday) ?? null) : null;
  return { today, next };
}

/** Where "now" falls in today's list: the index of the first appointment that hasn't started yet
 *  (list length = after the last one). null = before the first one (no line needed). */
export function nowLineIndex(items: TodayItem[], now: Date): number | null {
  const ms = now.getTime();
  const i = items.findIndex((a) => Date.parse(a.start) > ms);
  if (i === 0) return null;
  return i === -1 ? items.length : i;
}
