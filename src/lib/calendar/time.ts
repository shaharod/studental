/**
 * Date/time helpers for the calendar forms. All local times are in the
 * configured time zone (Asia/Jerusalem), whatever the device is set to.
 */
import { DateTime } from "luxon";

/** "2026-12-10T09:00:00+02:00" -> { date: "2026-12-10", time: "09:00" } in the given zone. */
export function toLocalParts(isoTime: string, timeZone: string): { date: string; time: string } {
  const dt = DateTime.fromISO(isoTime, { zone: timeZone });
  return { date: dt.toFormat("yyyy-MM-dd"), time: dt.toFormat("HH:mm") };
}

/** The opposite: a local date + time in the zone -> an exact ISO time, or null if invalid. */
export function fromLocalParts(date: string, time: string, timeZone: string): string | null {
  const dt = DateTime.fromISO(`${date}T${time}`, { zone: timeZone });
  return dt.isValid ? dt.toISO() : null;
}

export function addMinutes(isoTime: string, minutes: number): string {
  return DateTime.fromISO(isoTime, { setZone: true }).plus({ minutes }).toISO()!;
}

export function minutesBetween(startIso: string, endIso: string): number {
  return Math.round(DateTime.fromISO(endIso).diff(DateTime.fromISO(startIso), "minutes").minutes);
}

/** The next time on the grid at or after `now`, in the zone. */
export function nextGridTime(now: Date, timeZone: string, gridMin: number): string {
  const dt = DateTime.fromJSDate(now, { zone: timeZone }).startOf("minute");
  const minuteOfDay = dt.hour * 60 + dt.minute;
  const rounded = Math.ceil(minuteOfDay / gridMin) * gridMin;
  return dt.startOf("day").plus({ minutes: rounded }).toISO()!;
}

/** "Thu 10 Dec, 09:00–11:00" in the given language. */
export function formatRange(startIso: string, endIso: string, timeZone: string, locale: string): string {
  const s = DateTime.fromISO(startIso, { zone: timeZone }).setLocale(locale);
  const e = DateTime.fromISO(endIso, { zone: timeZone }).setLocale(locale);
  return `${s.toFormat("ccc d LLL")}, ${s.toFormat("HH:mm")}–${e.toFormat("HH:mm")}`;
}

/**
 * The calendar's title for the dates shown (end not included), short enough for a phone.
 * The year is written only when it isn't the current year (`now`):
 *   this year: "Dec", "Nov–Dec";  across a new year: "Dec–Jan";  another year: "Jan 2027", "Nov–Dec 2027".
 */
export function shortTitle(startIso: string, endIso: string, timeZone: string, locale: string, now: Date): string {
  const s = DateTime.fromISO(startIso, { zone: timeZone }).setLocale(locale);
  const e = DateTime.fromISO(endIso, { zone: timeZone }).minus({ milliseconds: 1 }).setLocale(locale);
  const thisYear = DateTime.fromJSDate(now, { zone: timeZone }).year;
  if (s.year !== e.year) return `${s.toFormat("LLL")}–${e.toFormat("LLL")}`;
  const year = s.year === thisYear ? "" : ` ${s.year}`;
  if (s.month !== e.month) return `${s.toFormat("LLL")}–${e.toFormat("LLL")}${year}`;
  return `${s.toFormat("LLL")}${year}`;
}
