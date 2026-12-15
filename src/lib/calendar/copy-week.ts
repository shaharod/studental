/**
 * "Copy last week": my free time from the week before, moved one week ahead.
 * Local clock times stay the same (09:00 stays 09:00, also across a summer-time change).
 */
import { DateTime } from "luxon";
import { freeTimeChange, type IsoRange, type Span } from "./free-time";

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

/**
 * What to add: each of last week's blocks, one week later (keeping anything else on it, such as who sees it). Left out: blocks that would already
 * be over (`now`), and blocks I'm already free for completely this week.
 */
export function copyPlan<T extends IsoRange>(lastWeek: T[], myFreeNow: Span[], now: number, timeZone: string): T[] {
  return lastWeek
    .map((b) => ({ ...b, start: shiftDays(b.start, timeZone, 7), end: shiftDays(b.end, timeZone, 7) }))
    .filter((b) => Date.parse(b.end) > now)
    .filter((b) => freeTimeChange(myFreeNow, { start: Date.parse(b.start), end: Date.parse(b.end) }) !== "inside");
}
