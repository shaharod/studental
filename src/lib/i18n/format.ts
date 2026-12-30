/**
 * Dates, times and numbers in the user's language, always in the app's time zone (Asia/Jerusalem),
 * whatever the device is set to. A plain module: server and browser.
 *
 *   formatLocale = appConfig.i18n.formatLocale[locale]   (server: formatLocaleOf(locale); browser: useFormatLocale())
 *   const o = { formatLocale, timeZone };  formatDay(iso, now, o) → "Thu 10 Dec" / "יום ה׳, 10 בדצמ׳"
 *
 * English keeps the exact patterns the app always used ("Thu 10 Dec 2026", no comma), so nothing changes
 * there. Other languages use the browser's own Intl rules: Hebrew needs words the patterns can't make
 * ("10 בדצמ׳", with ב). Times are 24-hour everywhere ("09:00").
 *
 * In a right-to-left language a time range such as "09:00–11:00" would show back to front ("11:00–09:00")
 * inside Hebrew text: it is wrapped in invisible left-to-right marks (LRI … PDI) so it reads correctly.
 */
import { DateTime } from "luxon";

export type FormatOptions = { formatLocale: string; timeZone: string };

/** The named formats: the English pattern (Luxon) and the Intl options for every other language. */
const FORMATS = {
  /** "Thu 10 Dec" */
  day: ["ccc d LLL", { weekday: "short", day: "numeric", month: "short" }],
  /** "Thu 10 Dec 2026" */
  dayYear: ["ccc d LLL yyyy", { weekday: "short", day: "numeric", month: "short", year: "numeric" }],
  /** "Thursday 10 Dec" */
  dayLong: ["cccc d LLL", { weekday: "long", day: "numeric", month: "short" }],
  /** "Thursday, 10 December" (Home, above the greeting) */
  fullDay: ["cccc, d LLLL", { weekday: "long", day: "numeric", month: "long" }],
  /** "10 Dec" */
  dayMonth: ["d LLL", { day: "numeric", month: "short" }],
  /** "10 Dec 2026" */
  dateYear: ["d LLL yyyy", { day: "numeric", month: "short", year: "numeric" }],
  /** "Thu" */
  weekday: ["ccc", { weekday: "short" }],
  /** "Thursday" */
  weekdayLong: ["cccc", { weekday: "long" }],
  /** "Dec" */
  month: ["LLL", { month: "short" }],
} as const satisfies Record<string, readonly [string, Intl.DateTimeFormatOptions]>;

export type FormatName = keyof typeof FORMATS;

const LRI = "\u2066";
const PDI = "\u2069";

function isEnglish(formatLocale: string): boolean {
  return formatLocale.toLowerCase().startsWith("en");
}

/** Right-to-left language (Hebrew, Arabic…): ranges get left-to-right marks. */
export function isRtlFormat(formatLocale: string): boolean {
  return /^(he|iw|ar|fa|ur|yi)\b/i.test(formatLocale);
}

function toDateTime(at: string | Date | DateTime, timeZone: string): DateTime {
  if (at instanceof DateTime) return at.setZone(timeZone);
  if (at instanceof Date) return DateTime.fromJSDate(at, { zone: timeZone });
  return DateTime.fromISO(at, { zone: timeZone });
}

/** One named format of a moment (ISO text, Date or Luxon DateTime), in the zone. */
export function formatAs(name: FormatName, at: string | Date | DateTime, o: FormatOptions): string {
  const dt = toDateTime(at, o.timeZone);
  const [pattern, intl] = FORMATS[name];
  if (isEnglish(o.formatLocale)) return dt.setLocale(o.formatLocale).toFormat(pattern);
  return new Intl.DateTimeFormat(o.formatLocale, { ...intl, timeZone: o.timeZone }).format(dt.toJSDate());
}

/** A calendar date with no time ("2026-12-10"), e.g. a log entry's day: no time zone shift. */
export function formatDate(name: FormatName, isoDate: string, formatLocale: string): string {
  return formatAs(name, DateTime.fromISO(isoDate, { zone: "UTC" }), { formatLocale, timeZone: "UTC" });
}

/** Two calendar dates: "6 – 13 Jan", "28 Dec – 4 Jan"; the years only when one isn't the year of `now`. */
export function formatDateRange(from: string, to: string, now: string, formatLocale: string): string {
  const name = from.slice(0, 4) === to.slice(0, 4) && from.slice(0, 4) !== now.slice(0, 4) ? "dateYear" : "dayMonth";
  const end = formatDate(name, to, formatLocale);
  if (from === to) return end;
  // The same month: its name once, in the languages that write the day first ("6 – 13 Jan").
  const start = from.slice(0, 7) === to.slice(0, 7) ? String(Number(from.slice(8, 10))) : formatDate(name, from, formatLocale);
  return `${start} – ${end}`;
}

/** "09:00" (24-hour, every language). */
export function formatTime(at: string | Date | DateTime, o: Pick<FormatOptions, "timeZone">): string {
  return toDateTime(at, o.timeZone).toFormat("HH:mm");
}

/** "09:00–11:00"; safe inside Hebrew text. `to` may be a ready text such as "24:00". */
export function formatTimeRange(from: string, to: string, formatLocale: string): string {
  const range = `${from}–${to}`;
  return isRtlFormat(formatLocale) ? `${LRI}${range}${PDI}` : range;
}

/** True when both moments are in the same year (in the zone). */
function sameYear(a: string | Date | DateTime, b: string | Date | DateTime, timeZone: string): boolean {
  return toDateTime(a, timeZone).year === toDateTime(b, timeZone).year;
}

/** "Sat 12 Dec", with the year when it isn't the year of `now`. */
export function formatDay(at: string | Date | DateTime, now: string | Date | DateTime, o: FormatOptions): string {
  return formatAs(sameYear(at, now, o.timeZone) ? "day" : "dayYear", at, o);
}

/** "Thu 10 Dec, 09:00" (+ the year when it isn't the year of `now`). */
export function formatDayTime(at: string | Date | DateTime, now: string | Date | DateTime, o: FormatOptions): string {
  return `${formatDay(at, now, o)}, ${formatTime(at, o)}`;
}

/** "Thu 10 Dec, 09:00–11:00" (always without the year). */
export function formatRange(startIso: string, endIso: string, o: FormatOptions): string {
  return `${formatAs("day", startIso, o)}, ${formatTimeRange(formatTime(startIso, o), formatTime(endIso, o), o.formatLocale)}`;
}

/** "Thu 10 Dec, 09:00–11:00", with the year when it isn't the year of `now`. */
export function formatVisit(startIso: string, endIso: string, now: string, o: FormatOptions): string {
  const times = formatTimeRange(formatTime(startIso, o), formatTime(endIso, o), o.formatLocale);
  return `${formatDay(startIso, now, o)}, ${times}`;
}

/** A weekday's name: 0 = Sunday … 6 = Saturday. */
export function weekdayName(weekday: number, formatLocale: string, width: "short" | "long" = "short"): string {
  // 4 Jan 1970 was a Sunday.
  return formatDate(width === "short" ? "weekday" : "weekdayLong", `1970-01-${String(4 + weekday).padStart(2, "0")}`, formatLocale);
}

/** A date and time spelled out for an email: "Thursday, 10 December 2026 at 09:00". */
export function formatLongDateTime(at: Date, o: FormatOptions): string {
  return new Intl.DateTimeFormat(o.formatLocale, { timeZone: o.timeZone, dateStyle: "full", timeStyle: "short" }).format(at);
}

/** A whole number in the language's digits and grouping ("1,234"). */
export function formatNumber(n: number, formatLocale: string): string {
  return new Intl.NumberFormat(formatLocale).format(n);
}
