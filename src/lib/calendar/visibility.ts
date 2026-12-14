/**
 * Who sees one of my open slots (M2-B2): "visible to".
 *   null      = all my partners (also ones added later): the default.
 *   [a, b]    = only these partners.
 *   []        = only me.
 * Pure functions, so they're easy to test.
 */
import type { Person } from "./types";

export type VisibleTo = string[] | null;

/** The same choice? (Lists compare as sets.) */
export function sameVisibility(a: VisibleTo | undefined, b: VisibleTo | undefined): boolean {
  const x = a ?? null;
  const y = b ?? null;
  if (x === null || y === null) return x === y;
  return x.length === y.length && x.every((id) => y.includes(id));
}

/** Does this partner see a slot with this choice? */
export function visibleToPartner(visibleTo: VisibleTo | undefined, partnerId: string): boolean {
  return visibleTo == null || visibleTo.includes(partnerId);
}

/**
 * A short label for a slot that isn't visible to all my partners: "Only me", "Only Lexie",
 * "Only Lexie, Owen". Null for the default (all partners) and when I have no partners.
 * Former partners in the list are left out.
 */
export function visibilityLabel(visibleTo: VisibleTo | undefined, partners: Person[]): string | null {
  if (visibleTo == null || partners.length === 0) return null;
  const names = partners.filter((p) => visibleTo.includes(p.id)).map((p) => p.name);
  return names.length === 0 ? "Only me" : `Only ${names.join(", ")}`;
}

/** What to save: "all" → null; otherwise only the ticked partners (sorted, no repeats). */
export function visibilityChoice(all: boolean, ticked: string[]): VisibleTo {
  return all ? null : [...new Set(ticked)].sort();
}
