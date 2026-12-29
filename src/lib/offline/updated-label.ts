/** Offline (O1): the time in the bar "Offline, last updated …". Owner: offline-engine. */
import { DateTime } from "luxon";
import { appConfig } from "@/config/app.config";
import { formatAs, formatTime } from "@/lib/i18n/format";

/**
 * "10:32" today, "Mon 10:32" within the last week, else "3 Dec, 10:32" (with the year if not this
 * year). Day and month names in `formatLocale` (English by default).
 */
export function updatedLabel(at: number, now: number, timeZone: string, formatLocale: string = appConfig.i18n.formatLocale.en): string {
  const t = DateTime.fromMillis(at, { zone: timeZone });
  const n = DateTime.fromMillis(now, { zone: timeZone });
  const o = { formatLocale, timeZone };
  const time = formatTime(t, o);
  if (t.hasSame(n, "day")) return time;
  if (n.startOf("day").diff(t.startOf("day"), "days").days < 7) return `${formatAs("weekday", t, o)} ${time}`;
  return `${formatAs(t.hasSame(n, "year") ? "dayMonth" : "dateYear", t, o)}, ${time}`;
}
