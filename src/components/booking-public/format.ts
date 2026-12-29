/**
 * Texts and grouping for the patient's booking page (pure functions, tested in format.test.ts).
 * Times are always in the configured zone (calendar.timeZone), whatever the patient's phone says.
 */
import { DateTime } from "luxon";
import { formatAs, formatTimeRange } from "@/lib/i18n/format";
import type { BookingWindow } from "@/lib/booking/types";

/** "Meredith Grey" -> "Meredith". */
export function firstName(fullName: string): string {
  return fullName.trim().split(/\s+/)[0] ?? fullName;
}

/** A length for the patient, in words: "About 45 minutes", "About 1 hour", "About 2½ hours",
 *  "About 2 hours 15 minutes". */
export function aboutLength(minutes: number): string {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  const hours = (n: number | string, plural: boolean) => `${n} ${plural ? "hours" : "hour"}`;
  if (h === 0) return `About ${m} minutes`;
  if (m === 0) return `About ${hours(h, h > 1)}`;
  if (m === 30) return `About ${hours(`${h}½`, true)}`;
  return `About ${hours(h, h > 1)} ${m} minutes`;
}

export type WindowDay = {
  /** "2026-12-20" in the zone. */
  date: string;
  /** "Sun 20 Dec" (with the year when it isn't the year of `now`). */
  label: string;
  /** The parts of a day's button: "Sun", "20", "Dec" (the year is only in `label`). */
  weekday: string;
  dayOfMonth: string;
  month: string;
  windows: BookingWindow[];
};

/** The windows by local day, soonest first (days and the windows inside each). */
export function groupByDay(windows: BookingWindow[], now: string, timeZone: string, locale: string): WindowDay[] {
  const sorted = [...windows].sort((a, b) => Date.parse(a.start) - Date.parse(b.start));
  const nowYear = DateTime.fromISO(now, { zone: timeZone }).year;
  const days: WindowDay[] = [];
  for (const w of sorted) {
    const dt = DateTime.fromISO(w.start, { zone: timeZone });
    const o = { formatLocale: locale, timeZone };
    const date = dt.toISODate()!;
    let day = days.at(-1);
    if (day?.date !== date) {
      day = {
        date,
        label: formatAs(dt.year === nowYear ? "day" : "dayYear", dt, o),
        weekday: formatAs("weekday", dt, o),
        dayOfMonth: dt.toFormat("d"),
        month: formatAs("month", dt, o),
        windows: [],
      };
      days.push(day);
    }
    day.windows.push(w);
  }
  return days;
}

/** "10:00–13:00" (kept left-to-right in Hebrew when `locale` is given). */
export function formatHours(w: BookingWindow, timeZone: string, locale = ""): string {
  const s = DateTime.fromISO(w.start, { zone: timeZone });
  const e = DateTime.fromISO(w.end, { zone: timeZone });
  return formatTimeRange(s.toFormat("HH:mm"), e.toFormat("HH:mm"), locale);
}

/** A quick shape check before asking the database: URL-safe characters only, and not longer than
 *  any encoding of booking.tokenBytes random bytes could be (hex = 2 characters per byte). */
export function looksLikeToken(token: unknown, tokenBytes: number): token is string {
  return typeof token === "string" && token.length > 0 && token.length <= tokenBytes * 2 && /^[A-Za-z0-9_-]+$/.test(token);
}
