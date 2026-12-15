/**
 * The calendar slides like Apple Calendar: the weeks before and after sit next to the one shown,
 * so they are drawn too. Each week is loaded on its own; this puts several loaded weeks together.
 *
 * People (me, partners) come from the newest load (the first one given). Something that crosses
 * from one week into the next (an appointment, an open slot) comes back with both weeks: it is
 * kept once.
 */
import type { AvailabilityBlock, CalendarData } from "./types";

const blockKey = (b: AvailabilityBlock) => `${b.userId}|${Date.parse(b.start)}|${Date.parse(b.end)}`;

function uniqueBy<T>(items: T[], key: (item: T) => string): T[] {
  const seen = new Set<string>();
  return items.filter((item) => {
    const k = key(item);
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });
}

/** Several loaded date ranges as one. `newest` first: its people are used. Null if none. */
export function mergeCalendarData(newest: CalendarData | undefined, ...rest: (CalendarData | undefined)[]): CalendarData | null {
  const all = [newest, ...rest].filter((d): d is CalendarData => !!d);
  if (all.length === 0) return null;
  const [first] = all;
  return {
    me: first.me,
    partners: first.partners,
    others: uniqueBy(all.flatMap((d) => d.others ?? []), (p) => p.id),
    availability: uniqueBy(all.flatMap((d) => d.availability), blockKey),
    shared: uniqueBy(all.flatMap((d) => d.shared ?? []), blockKey),
    appointments: uniqueBy(all.flatMap((d) => d.appointments), (a) => a.id),
  };
}

/**
 * The part of some loaded data that falls in a shorter range (a day out of a loaded week), so a
 * switch from Week to Day shows the days around at once. Null if `loaded` doesn't cover `range`.
 */
export function sliceCalendarData(
  loaded: { start: string; end: string; data: CalendarData },
  range: { start: string; end: string },
): CalendarData | null {
  const [from, to] = [Date.parse(range.start), Date.parse(range.end)];
  if (Date.parse(loaded.start) > from || Date.parse(loaded.end) < to) return null;
  const overlaps = (x: { start: string; end: string }) => Date.parse(x.start) < to && Date.parse(x.end) > from;
  const d = loaded.data;
  return {
    ...d,
    availability: d.availability.filter(overlaps),
    shared: (d.shared ?? []).filter(overlaps),
    appointments: d.appointments.filter(overlaps),
  };
}
