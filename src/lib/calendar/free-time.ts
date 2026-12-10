/**
 * Works out the colored "free time" stripes of the calendar.
 *
 * Input: each person's free-time blocks and their busy times (appointments).
 * Output: non-overlapping pieces of time, each marked as
 *   "mine"    = only I am free,
 *   "partner" = only my partner is free,
 *   "both"    = we are both really free (nobody is booked) -> a patient can come.
 * Times are plain numbers (milliseconds since 1970), so this file has no date library.
 */

export type Span = { start: number; end: number };
export type FreeKind = "mine" | "partner" | "both";
export type FreeSegment = Span & { kind: FreeKind };

/** Free time minus busy time, for one person. Result is sorted and non-overlapping. */
export function subtractBusy(free: Span[], busy: Span[]): Span[] {
  let pieces = normalize(free);
  for (const b of normalize(busy)) {
    const next: Span[] = [];
    for (const p of pieces) {
      if (b.end <= p.start || b.start >= p.end) {
        next.push(p); // no overlap
        continue;
      }
      if (p.start < b.start) next.push({ start: p.start, end: b.start });
      if (b.end < p.end) next.push({ start: b.end, end: p.end });
    }
    pieces = next;
  }
  return pieces;
}

/**
 * Splits time into colored segments.
 * `partner` is null when there is no partner: then all my free time is "mine".
 */
export function freeSegments(
  mine: { free: Span[]; busy: Span[] },
  partner: { free: Span[]; busy: Span[] } | null,
): FreeSegment[] {
  const myFree = subtractBusy(mine.free, mine.busy);
  if (!partner) return myFree.map((s) => ({ ...s, kind: "mine" }));
  const theirFree = subtractBusy(partner.free, partner.busy);

  // Cut the timeline at every start/end, then label each small piece.
  const cuts = [...new Set([...myFree, ...theirFree].flatMap((s) => [s.start, s.end]))].sort((a, b) => a - b);
  const inside = (list: Span[], t: number) => list.some((s) => s.start <= t && t < s.end);

  const out: FreeSegment[] = [];
  for (let i = 0; i < cuts.length - 1; i++) {
    const start = cuts[i];
    const end = cuts[i + 1];
    const me = inside(myFree, start);
    const them = inside(theirFree, start);
    const kind: FreeKind | null = me && them ? "both" : me ? "mine" : them ? "partner" : null;
    if (!kind) continue;
    const last = out[out.length - 1];
    if (last && last.kind === kind && last.end === start) last.end = end; // join neighbours
    else out.push({ start, end, kind });
  }
  return out;
}

/** Sorts spans and joins overlapping or touching ones. */
function normalize(spans: Span[]): Span[] {
  const sorted = spans.filter((s) => s.end > s.start).sort((a, b) => a.start - b.start);
  const out: Span[] = [];
  for (const s of sorted) {
    const last = out[out.length - 1];
    if (last && s.start <= last.end) last.end = Math.max(last.end, s.end);
    else out.push({ ...s });
  }
  return out;
}

/** Does `span` touch any of the free blocks? */
export function overlapsAny(blocks: Span[], span: Span): boolean {
  return blocks.some((b) => b.start < span.end && span.start < b.end);
}

/**
 * Where "+ Appointment" should start: the first free block that hasn't ended by `now`,
 * or (if all of them are in the past) the first one. Null when there is no free time at all.
 */
export function pickFreeBlock(blocks: Span[], now: number): Span | null {
  const sorted = normalize(blocks);
  return sorted.find((b) => b.end > now) ?? sorted[0] ?? null;
}

export type IsoRange = { start: string; end: string }; // ISO times

/** The pieces of `old` that `next` doesn't cover (0, 1 or 2 pieces). */
export function outside(old: IsoRange, next: IsoRange): IsoRange[] {
  const t = (iso: string) => Date.parse(iso);
  if (t(next.end) <= t(old.start) || t(next.start) >= t(old.end)) return [old]; // no overlap: all of it
  const parts: IsoRange[] = [];
  if (t(old.start) < t(next.start)) parts.push({ start: old.start, end: next.start });
  if (t(next.end) < t(old.end)) parts.push({ start: next.end, end: old.end });
  return parts;
}

/**
 * How a new free-time span relates to my existing free time:
 *   "inside"  = already free for all of it (nothing to add),
 *   "extends" = overlaps or touches a block (they'll be joined into one),
 *   "new"     = separate from all blocks.
 */
export function freeTimeChange(blocks: Span[], span: Span): "inside" | "extends" | "new" {
  const merged = normalize(blocks);
  if (merged.some((b) => b.start <= span.start && span.end <= b.end)) return "inside";
  if (merged.some((b) => b.start <= span.end && span.start <= b.end)) return "extends";
  return "new";
}
