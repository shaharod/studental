/**
 * Offline (O1): calendar weeks saved on the device. One copy per week (a day view reads its week),
 * under the key "calendar:<the week's first day, yyyy-MM-dd>". The calendar screen and the warm-up
 * (warm-data.ts) use the same keys. Contract: docs/offline-contract.md.
 */
import { shiftDays, weekOf } from "@/lib/calendar/copy-week";
import { sliceCalendarData } from "@/lib/calendar/merge";
import { toLocalParts } from "@/lib/calendar/time";
import type { ActionResult, CalendarData } from "@/lib/calendar/types";
import { withOfflineCopy } from "@/lib/offline/copy";
import type { CopyResult, OfflineSettings } from "@/lib/offline/types";

type Range = { start: string; end: string };

/** The week some time falls in (from the week's first day, in the calendar's time zone). */
export function weekRange(iso: string, timeZone: string, weekStart: number): Range {
  return weekOf(iso, timeZone, weekStart);
}

/** The saved-copy key of the week starting at `weekStartIso`. */
export function weekKey(weekStartIso: string, timeZone: string): string {
  return `calendar:${toLocalParts(weekStartIso, timeZone).date}`;
}

/**
 * One week, through the device copy: fresh from the server (and saved), or the copy saved earlier
 * when the server can't be reached.
 */
export function loadWeek(
  userId: string,
  week: Range,
  timeZone: string,
  load: () => Promise<ActionResult<CalendarData>>,
): Promise<CopyResult<CalendarData>> {
  return withOfflineCopy(userId, weekKey(week.start, timeZone), load);
}

/**
 * Several weeks in ONE server request (server actions run one at a time, so many small requests
 * would hold up the user's taps), each saved under its own week key.
 * `loadAll` loads from the first week's start to the last week's end.
 */
export function loadWeeks(
  userId: string,
  weeks: Range[],
  timeZone: string,
  loadAll: (from: string, to: string) => Promise<ActionResult<CalendarData>>,
): Promise<CopyResult<CalendarData>[]> {
  if (weeks.length === 0) return Promise.resolve([]);
  const from = weeks[0].start;
  const to = weeks[weeks.length - 1].end;
  let all: Promise<ActionResult<CalendarData>> | null = null;
  const once = () => (all ??= loadAll(from, to));
  return Promise.all(
    weeks.map((week) =>
      loadWeek(userId, week, timeZone, async () => {
        const r = await once();
        if (!r.ok) return r;
        const part = sliceCalendarData({ start: from, end: to, data: r.data }, week);
        return part ? { ok: true, data: part } : { ok: false, error: "" };
      }),
    ),
  );
}

/**
 * The weeks before and after (for sliding), in ONE request (fetchCalendarAround), each through its
 * own device copy.
 */
export function loadWeeksAround(
  userId: string,
  before: Range,
  after: Range,
  timeZone: string,
  loadBoth: (before: Range, after: Range) => Promise<ActionResult<{ before: CalendarData; after: CalendarData }>>,
): Promise<CopyResult<CalendarData>[]> {
  let both: ReturnType<typeof loadBoth> | null = null;
  const once = () => (both ??= loadBoth(before, after));
  const part = (side: "before" | "after") => async (): Promise<ActionResult<CalendarData>> => {
    const r = await once();
    return r.ok ? { ok: true, data: r.data[side] } : r;
  };
  return Promise.all([loadWeek(userId, before, timeZone, part("before")), loadWeek(userId, after, timeZone, part("after"))]);
}

/** The weeks the warm-up saves: weeksBack before the current week to weeksAhead after it. */
export function weeksToKeep(now: number, settings: OfflineSettings): Range[] {
  const { weeksBack, weeksAhead, timeZone, weekStart } = settings;
  const current = weekRange(new Date(now).toISOString(), timeZone, weekStart);
  const weeks: Range[] = [];
  for (let k = -weeksBack; k <= weeksAhead; k++) {
    const start = shiftDays(current.start, timeZone, 7 * k);
    weeks.push({ start, end: shiftDays(start, timeZone, 7) });
  }
  return weeks;
}

