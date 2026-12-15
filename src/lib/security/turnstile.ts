/**
 * Cloudflare Turnstile, the "are you a human" check on the public booking page (when
 * security.turnstileOn). The page's widget gives a one-time token; the server asks Cloudflare
 * whether it is genuine before the request is accepted.
 *
 * Pure (fetch is passed in), tested in turnstile.test.ts.
 */

/** Set on the widget and checked on the answer, so a token made for another page doesn't count. */
export const TURNSTILE_ACTION = "booking_request";

/** Cloudflare's tokens are at most this long; anything longer is not one. */
export const TURNSTILE_TOKEN_MAX_LENGTH = 2048;

export type TurnstileVerifyInput = {
  token: string | null;
  secret: string;
  /** The visitor's address (optional to Cloudflare; helps it judge). */
  ip: string | null;
  verifyUrl: string;
  timeoutMs: number;
  fetchFn?: typeof fetch;
};

/** True only when Cloudflare says the token is genuine, unused and made for our action. */
export async function verifyTurnstile({ token, secret, ip, verifyUrl, timeoutMs, fetchFn = fetch }: TurnstileVerifyInput): Promise<boolean> {
  if (!token || token.length > TURNSTILE_TOKEN_MAX_LENGTH || !secret) return false;
  const body = new URLSearchParams({ secret, response: token });
  if (ip && ip !== "unknown") body.set("remoteip", ip);
  try {
    const res = await fetchFn(verifyUrl, { method: "POST", body, signal: AbortSignal.timeout(timeoutMs) });
    if (!res.ok) return false;
    const answer = (await res.json()) as { success?: unknown; action?: unknown; metadata?: { result_with_testing_key?: unknown } };
    if (answer.success !== true) return false;
    // Real keys echo the widget's action. Cloudflare's public test secrets (used only in local
    // tests; a real secret never gives this) send no action and say so in metadata.
    if (answer.action === undefined) return answer.metadata?.result_with_testing_key === true;
    return answer.action === TURNSTILE_ACTION;
  } catch {
    // No answer in time, or not JSON: treat as not checked (fail closed).
    return false;
  }
}
