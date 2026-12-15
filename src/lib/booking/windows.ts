/**
 * Booking links (M2-F): cutting open time into windows. Pure (no database, no clock), so it is
 * easy to test; fetchWindowCandidates (src/server/booking/actions.ts) feeds it what the database
 * returns. The database checks every window again when the link is made.
 *
 * The rule (user's idea): take the open time (with a partner: the time both are open), take out
 * the appointments, and cut each free piece into back-to-back windows of exactly the length,
 * from the piece's start. Leftovers shorter than the length are dropped. A window starting
 * before `earliest` (booking.minNoticeHours from now) is dropped too; the others keep their place.
 */
import { DateTime } from "luxon";
import type { BookingWindow } from "./types";

/** A time range: ISO starts and ends with offset. */
export type TimeRange = { start: string; end: string };

type Ms = { s: number; e: number };

const MINUTE_MS = 60_000;

/** Sorted, touching or overlapping ranges joined. */
function merge(ranges: Ms[]): Ms[] {
  const sorted = ranges.filter((r) => r.e > r.s).sort((a, b) => a.s - b.s);
  const out: Ms[] = [];
  for (const r of sorted) {
    const last = out[out.length - 1];
    if (last && r.s <= last.e) last.e = Math.max(last.e, r.e);
    else out.push({ ...r });
  }
  return out;
}

/** `open` minus `busy`. Both merged. */
function subtract(open: Ms[], busy: Ms[]): Ms[] {
  const out: Ms[] = [];
  for (const o of open) {
    let start = o.s;
    for (const b of busy) {
      if (b.e <= start || b.s >= o.e) continue;
      if (b.s > start) out.push({ s: start, e: b.s });
      start = Math.max(start, b.e);
    }
    if (start < o.e) out.push({ s: start, e: o.e });
  }
  return out;
}

/** An instant as ISO with the offset of `timeZone`, e.g. "2026-12-20T08:00:00.000+02:00". */
export function toZonedIso(ms: number, timeZone: string): string {
  return DateTime.fromMillis(ms, { zone: timeZone }).toISO()!;
}

/**
 * The windows to offer, soonest first, as ISO times in `timeZone`.
 * `durationMin` must be positive; `earliest` is an ISO time.
 */
export function cutWindows(input: {
  open: TimeRange[];
  busy: TimeRange[];
  durationMin: number;
  earliest: string;
  timeZone: string;
}): BookingWindow[] {
  const { durationMin, timeZone } = input;
  if (!(durationMin > 0)) return [];
  const toMs = (r: TimeRange): Ms => ({ s: Date.parse(r.start), e: Date.parse(r.end) });
  const free = subtract(merge(input.open.map(toMs)), merge(input.busy.map(toMs)));
  const len = durationMin * MINUTE_MS;
  const earliest = Date.parse(input.earliest);

  const out: BookingWindow[] = [];
  for (const piece of free) {
    for (let t = piece.s; t + len <= piece.e; t += len) {
      if (t >= earliest) out.push({ start: toZonedIso(t, timeZone), end: toZonedIso(t + len, timeZone) });
    }
  }
  return out;
}
