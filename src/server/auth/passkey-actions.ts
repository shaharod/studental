"use server";
/**
 * Passkey login and the passkey list (Revision 4 step 2). STAND-IN: signatures are final,
 * bodies come from the lead. Every call goes through our server: the browser never talks to Supabase.
 *
 * Log in:   startPasskeyLogin() → runPasskeyGet(options) → finishPasskeyLogin(challengeId, credential, joinToken)
 *           (finish redirects into the app on success; returns an error otherwise)
 * Add one:  startAddPasskey()   → runPasskeyCreate(options) → finishAddPasskey(challengeId, credential, name)
 */
import type { MyPasskey, PasskeyCredentialJson, PasskeyResult, PasskeyStart } from "@/lib/auth/passkey-types";

const NOT_BUILT = "Not built yet.";

export async function startPasskeyLogin(): Promise<PasskeyStart> {
  return { ok: false, error: NOT_BUILT };
}

/** On success: redirect (Home with the welcome message, or the invite link joinToken came from). */
export async function finishPasskeyLogin(
  _challengeId: string,
  _credential: PasskeyCredentialJson,
  _joinToken?: string,
): Promise<PasskeyResult> {
  return { ok: false, error: NOT_BUILT };
}

/** Logged in (fully) only. */
export async function startAddPasskey(): Promise<PasskeyStart> {
  return { ok: false, error: NOT_BUILT };
}

/** name: e.g. "iPhone" (the screens suggest one from the browser; ≤ auth.passkey.nameMaxLength). */
export async function finishAddPasskey(
  _challengeId: string,
  _credential: PasskeyCredentialJson,
  _name: string,
): Promise<PasskeyResult> {
  return { ok: false, error: NOT_BUILT };
}

/** Newest first. */
export async function listMyPasskeys(): Promise<MyPasskey[]> {
  return [];
}

export async function renamePasskey(_id: string, _name: string): Promise<PasskeyResult> {
  return { ok: false, error: NOT_BUILT };
}

export async function deletePasskey(_id: string): Promise<PasskeyResult> {
  return { ok: false, error: NOT_BUILT };
}
