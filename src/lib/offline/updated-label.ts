/** Offline (O1): the time in the bar "Offline, last updated …". Owner: offline-engine. */
import { DateTime } from "luxon";

/** "10:32" today, "Mon 10:32" within the last week, else "3 Dec, 10:32" (with the year if not this year). */
export function updatedLabel(at: number, now: number, timeZone: string): string {
  const t = DateTime.fromMillis(at, { zone: timeZone });
  const n = DateTime.fromMillis(now, { zone: timeZone });
  if (t.hasSame(n, "day")) return t.toFormat("HH:mm");
  if (n.startOf("day").diff(t.startOf("day"), "days").days < 7) return t.toFormat("ccc HH:mm");
  return t.toFormat(t.hasSame(n, "year") ? "d LLL, HH:mm" : "d LLL yyyy, HH:mm");
}
