/**
 * The public booking gate's decision (src/server/booking/guard.ts wires in the real database,
 * Cloudflare and secrets). Order:
 *  1. Count this try for the visitor (keyed hash of the address). Too many lately: stop. Every try
 *     counts, also those that fail the human check, so a script can't keep guessing.
 *  2. The human check, when switched on.
 * Anything broken (database, missing secret, Cloudflare silent) stops the request: fail closed.
 */
import { clientIp, hashIp } from "./client-ip";

export type GuardResult = { ok: true } | { ok: false; reason: "too_many_tries" | "not_human" };

export type GuardDeps = {
  /** Key for the address hash (ipHashKey). */
  ipKey: Buffer;
  /** Counts one try; true = allowed. May throw. */
  rateHit: (ipHash: string) => Promise<boolean>;
  turnstileOn: boolean;
  /** Asks Cloudflare (verifyTurnstile with secret and URL filled in). */
  verifyHuman: (token: string | null, ip: string | null) => Promise<boolean>;
  /** Where to report a fault (never with the address). */
  logError: (message: string) => void;
};

export async function decideGuard(requestHeaders: Headers, turnstileToken: string | null, deps: GuardDeps): Promise<GuardResult> {
  const ip = clientIp(requestHeaders);
  let allowed: boolean;
  try {
    allowed = await deps.rateHit(hashIp(ip, deps.ipKey));
  } catch (e) {
    deps.logError(`booking guard: rate limit check failed: ${(e as Error).message}`);
    return { ok: false, reason: "too_many_tries" };
  }
  if (!allowed) return { ok: false, reason: "too_many_tries" };

  if (deps.turnstileOn && !(await deps.verifyHuman(turnstileToken, ip === "unknown" ? null : ip))) {
    return { ok: false, reason: "not_human" };
  }
  return { ok: true };
}
