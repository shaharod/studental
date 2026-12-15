/**
 * Booking links (M2-F): the gate in front of the public page's Request.
 *
 * CONTRACT (docs/booking-contract.md): booking-safety writes the body: limits on repeated tries
 * per IP address (config rateLimit.booking, counted in the database via
 * public_booking_rate_hit), and the Turnstile human check when security.turnstileOn.
 * The page's server action (booking-patient) calls this BEFORE requestPublicBooking.
 */
import "server-only";

export type GuardResult = { ok: true } | { ok: false; reason: "too_many_tries" | "not_human" };

/** `turnstileToken` is what the Turnstile widget gave the page (null while Turnstile is off). */
export async function guardPublicRequest(requestHeaders: Headers, turnstileToken: string | null): Promise<GuardResult> {
  void requestHeaders;
  void turnstileToken;
  return { ok: true }; // STAND-IN
}
