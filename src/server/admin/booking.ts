/**
 * Booking links (M2-F), the PUBLIC side: the patient's page has no login, so it reaches the
 * database only through these two narrow calls, made with the admin client (service role).
 *
 * CONTRACT (docs/booking-contract.md): names, inputs and outputs are fixed. booking-db writes
 * the bodies (calling the database's public_booking_* functions). They do NOT check limits on
 * repeated tries or the human check: the page's server action calls guardPublicRequest
 * (src/server/booking/guard.ts, booking-safety) first.
 *
 * PRIVACY: what comes back never holds a patient name, phone, code or the procedure.
 */
import "server-only";
import type { PublicBooking, PublicRequestResult } from "@/lib/booking/types";

/** What the page at bookingRoute(token) shows. A wrong or old code = { state: "inactive" }. */
export async function getPublicBooking(token: string): Promise<PublicBooking> {
  void token;
  // STAND-IN (booking-db replaces it)
  return {
    state: "choose",
    ownerName: "Meredith Grey",
    durationMin: 180,
    address: "Hadassah Ein Kerem, floor 2",
    note: "Please bring your X-rays.",
    windows: [
      { start: "2026-12-20T08:00:00+02:00", end: "2026-12-20T11:00:00+02:00" },
      { start: "2026-12-20T11:00:00+02:00", end: "2026-12-20T14:00:00+02:00" },
      { start: "2026-12-22T09:00:00+02:00", end: "2026-12-22T12:00:00+02:00" },
    ],
  };
}

/** The patient requests one offered window (its start, ISO with offset). Holds the time at once. */
export async function requestPublicBooking(token: string, start: string): Promise<PublicRequestResult> {
  void token;
  void start;
  return { ok: true }; // STAND-IN
}
