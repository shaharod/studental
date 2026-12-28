/**
 * Shared shapes for passkey login and the emailed login code (Revision 4 step 2).
 * Used by the server actions (src/server/auth/passkey-actions.ts, code-actions.ts) and the screens.
 */

/** One of my passkeys, as Account Settings → Passkeys lists it. Dates are ISO strings. */
export type MyPasskey = {
  id: string;
  name: string;
  createdAt: string;
  /** null = never used to log in yet. */
  lastUsedAt: string | null;
};

/**
 * The first half of a passkey step: what the browser hands to navigator.credentials.
 * `options` is the WebAuthn JSON form (PublicKeyCredential*OptionsJSON); pass it to
 * runPasskeyGet / runPasskeyCreate in src/lib/auth/webauthn-browser.ts unchanged.
 */
export type PasskeyStart =
  | { ok: true; challengeId: string; options: Record<string, unknown> }
  | { ok: false; error: string };

/** What the browser sends back: the credential's JSON form (PublicKeyCredential.toJSON()). */
export type PasskeyCredentialJson = Record<string, unknown>;

/** A passkey action's answer when it doesn't redirect. */
export type PasskeyResult = { ok: true } | { ok: false; error: string };

/** The code screen's facts (no code in it, ever). */
export type LoginCodeStatus = {
  /** "ca•••@studental.test": where the code went. */
  maskedEmail: string;
  /** Seconds until "Send a New Code" may be used (0 = now). */
  resendInSec: number;
  /** false = no code waiting (expired, used up, or never sent): show only "Send a New Code". */
  codeWaiting: boolean;
};
