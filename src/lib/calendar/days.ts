/**
 * Which days the week view shows, and which dates to load for it.
 *
 * The week view shows only the working days (Sunday to Thursday), plus a day off
 * (Friday, Saturday) when something on the screen falls on it, or when it's today.
 */
import { DateTime } from "luxon";

/** 0 = Sunday … 6 = Saturday, for a time in the zone. */
function weekdayOf(iso: string, timeZone: string): number {
  return DateTime.fromISO(iso, { zone: timeZone }).weekday % 7; // luxon: Monday 1 … Sunday 7
}

/**
 * The weekdays to hide: days off with nothing on them.
 * `items` = what is drawn on the screen; `today` = this moment if it's in the week shown
 * (today is never hidden), else null.
 */
export function hiddenDays(
  workingDays: number[],
  items: { start: string; end: string }[],
  timeZone: string,
  today: string | null,
): number[] {
  const used = new Set(workingDays);
  if (today) used.add(weekdayOf(today, timeZone));
  for (const i of items) {
    used.add(weekdayOf(i.start, timeZone));
    // The last moment of the item (an item ending at midnight doesn't use the next day).
    used.add(weekdayOf(new Date(Date.parse(i.end) - 1).toISOString(), timeZone));
  }
  return [0, 1, 2, 3, 4, 5, 6].filter((d) => !used.has(d));
}

/**
 * The whole week around a time, as ISO start/end (end not included).
 * The calendar loads the whole week even when it hides the days off: otherwise
 * something on a hidden day would never be loaded, so the day would never appear.
 */
export function weekAround(iso: string, timeZone: string, weekStart: number): { start: string; end: string } {
  const day = DateTime.fromISO(iso, { zone: timeZone }).startOf("day");
  const start = day.minus({ days: (day.weekday % 7 - weekStart + 7) % 7 });
  return { start: start.toISO()!, end: start.plus({ days: 7 }).toISO()! };
}
