/**
 * Who sees one of my open slots (M2-B2): "visible to".
 *   null      = all my partners (also ones added later): the default.
 *   [a, b]    = only these partners.
 *   []        = only me.
 * Pure functions, so they're easy to test.
 */
import type { Messages } from "@/lib/i18n/messages";
import { en as calendarEn } from "@/lib/i18n/messages/calendar";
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
 * Who sees one of my open slots, under "Open" (user, 2026-12-14): "Visible to: Everyone" (all my
 * partners, the default), "Visible to: Lexie, Owen", or "Visible to: Only me". Null when I have no
 * partners. Former partners in the list are left out. Pass `t.calendar` for the user's language.
 */
export function visibilityLabel(
  visibleTo: VisibleTo | undefined,
  partners: Person[],
  T: Messages["calendar"] = calendarEn,
): string | null {
  if (partners.length === 0) return null;
  if (visibleTo == null) return T.visibleTo(T.everyone);
  const names = partners.filter((p) => visibleTo.includes(p.id)).map((p) => p.name);
  return T.visibleTo(names.length === 0 ? T.onlyMe : names.join(", "));
}

/** What to save: "all" → null; otherwise only the ticked partners (sorted, no repeats). */
export function visibilityChoice(all: boolean, ticked: string[]): VisibleTo {
  return all ? null : [...new Set(ticked)].sort();
}
