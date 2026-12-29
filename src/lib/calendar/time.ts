/**
 * Date/time helpers for the calendar forms. All local times are in the
 * configured time zone (Asia/Jerusalem), whatever the device is set to.
 */
import { en as calendarEn } from "@/lib/i18n/messages/calendar";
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

/** "Thu 10 Dec, 09:00–11:00", with the year added when it isn't the year of `now`. */
export function formatVisit(startIso: string, endIso: string, now: string, timeZone: string, locale: string): string {
  const range = formatRange(startIso, endIso, timeZone, locale);
  const year = DateTime.fromISO(startIso, { zone: timeZone }).year;
  return year === DateTime.fromISO(now, { zone: timeZone }).year ? range : range.replace(",", ` ${year},`);
}

/** A length in minutes, written short: "45 min", "1 h", "1 h 30 min". */
const durationEn = calendarEn.duration;

/** "45 min", "1 h 30 min"; pass `t.calendar.duration` for the user's language. */
export function formatDuration(minutes: number, words: (h: number, m: number) => string = durationEn): string {
  return words(Math.floor(minutes / 60), minutes % 60);
}

/** "Sat 12 Dec", with the year added when it isn't the year of `now`. */
export function formatDay(isoTime: string, now: string, timeZone: string, locale: string): string {
  const d = DateTime.fromISO(isoTime, { zone: timeZone }).setLocale(locale);
  return d.year === DateTime.fromISO(now, { zone: timeZone }).year ? d.toFormat("ccc d LLL") : d.toFormat("ccc d LLL yyyy");
}
