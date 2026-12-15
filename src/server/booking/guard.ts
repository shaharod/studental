/**
 * Booking links (M2-F): the gate in front of the public page's Request.
 *
 * The page's server action (booking-patient) calls this BEFORE requestPublicBooking. It checks
 * (src/lib/security/guard-core.ts):
 *  - limits on repeated tries per visitor (config rateLimit.booking, counted in the database by
 *    public_booking_rate_hit). The database gets only a keyed hash of the IP address; the key is
 *    made from SUPABASE_SECRET_KEY (HKDF, its own label), so no extra secret to manage.
 *  - the Turnstile human check, when security.turnstileOn (needs TURNSTILE_SECRET_KEY).
 */
import "server-only";
import { appConfig } from "@/config/app.config";
import { publicBookingRateHit } from "@/server/admin/rate-limit";
import { ipHashKey } from "@/lib/security/client-ip";
import { decideGuard, type GuardResult } from "@/lib/security/guard-core";
import { verifyTurnstile } from "@/lib/security/turnstile";

export type { GuardResult };

let cachedKey: Buffer | null = null;
function ipKey(): Buffer {
  const secret = process.env.SUPABASE_SECRET_KEY;
  if (!secret) throw new Error("SUPABASE_SECRET_KEY is not set");
  cachedKey ??= ipHashKey(secret);
  return cachedKey;
}

/** `turnstileToken` is what the Turnstile widget gave the page (null while Turnstile is off). */
export async function guardPublicRequest(requestHeaders: Headers, turnstileToken: string | null): Promise<GuardResult> {
  const { turnstileOn, turnstile } = appConfig.security;
  return decideGuard(requestHeaders, turnstileToken, {
    ipKey: ipKey(),
    rateHit: publicBookingRateHit,
    turnstileOn,
    verifyHuman: async (token, ip) => {
      const secret = process.env.TURNSTILE_SECRET_KEY ?? "";
      if (!secret) {
        console.error("booking guard: security.turnstileOn but TURNSTILE_SECRET_KEY is not set");
        return false;
      }
      return verifyTurnstile({ token, secret, ip, verifyUrl: turnstile.verifyUrl, timeoutMs: turnstile.verifyTimeoutMs });
    },
    logError: (m) => console.error(m),
  });
}
