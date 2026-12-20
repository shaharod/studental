/**
 * One id per user action on open slots (M2-D). Every server call that one action makes (e.g.
 * "change the times" = add + remove, Copy Last Week = many adds) carries the same id, so each
 * partner gets ONE notice for the whole action, never one per call.
 * crypto.getRandomValues (not randomUUID): it also works over plain http on the LAN (phone testing).
 */
export function newActionId(): string {
  const b = crypto.getRandomValues(new Uint8Array(16));
  b[6] = (b[6] & 0x0f) | 0x40; // version 4
  b[8] = (b[8] & 0x3f) | 0x80; // variant
  const h = Array.from(b, (x) => x.toString(16).padStart(2, "0")).join("");
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}
