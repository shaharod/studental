/**
 * Week helpers for the calendar: the week a time falls in, and the same local time some days
 * later. Local clock times stay the same (09:00 stays 09:00, also across a summer-time change).
 * (The file's name is from the old "Copy last week" button, removed 2026-12-27.)
 */
import { DateTime } from "luxon";
import type { IsoRange } from "./free-time";

/** The week (first day 00:00 to the next week's first day) that a time falls in, in the zone. */
export function weekOf(iso: string, timeZone: string, weekStart: number): IsoRange {
  const day = DateTime.fromISO(iso, { zone: timeZone }).startOf("day");
  const start = day.minus({ days: (day.weekday % 7 - weekStart + 7) % 7 }); // luxon: Monday 1 … Sunday 7
  return { start: start.toISO()!, end: start.plus({ days: 7 }).toISO()! };
}

/** The same local time, `days` days later (or earlier, when negative). */
export function shiftDays(iso: string, timeZone: string, days: number): string {
  return DateTime.fromISO(iso, { zone: timeZone }).plus({ days }).toISO()!;
}
