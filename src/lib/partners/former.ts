/**
 * "A former partner" (L3, Delete My Account): when a partner deletes their account, the PAST
 * appointments we shared keep their place, but the database forgets who they were (the person's
 * id becomes empty, their name is gone). Screens show this name instead.
 */
export const FORMER_PARTNER = {
  /** Stands in for the missing id on screens (never a real user id: those are uuids). */
  id: "former-partner",
  name: "A former partner",
} as const;

/** A participant's id for screens: the deleted person's empty id becomes FORMER_PARTNER.id. */
export function participantId(userId: string | null): string {
  return userId ?? FORMER_PARTNER.id;
}
