"use server";
/**
 * The emailed login code (Revision 4 step 2). STAND-IN: signatures are final, bodies come from the lead.
 *
 * signIn (actions.ts) checks the password; when this browser hasn't passed a code in the last
 * auth.loginCode.trustDays days it emails a code and redirects to ROUTES.loginCode. Until the
 * code is right the person is half logged in: the proxy keeps them on that page.
 */
import type { LoginCodeStatus } from "@/lib/auth/passkey-types";
import type { FormState } from "@/server/auth/actions";

/** For the code page. */
export async function loginCodeStatus(): Promise<LoginCodeStatus> {
  return { maskedEmail: "", resendInSec: 0, codeWaiting: false };
}

/** Form field "code" (digits; spaces forgiven). Right code → redirect into the app. */
export async function verifyLoginCode(_prev: FormState, _form: FormData): Promise<FormState> {
  return { error: "Not built yet." };
}

/** "Send a New Code". */
export async function resendLoginCode(): Promise<{ ok: true } | { ok: false; error: string }> {
  return { ok: false, error: "Not built yet." };
}

/** "Use a different account": ends the half-finished login, back to the login page. */
export async function cancelLoginCode(): Promise<void> {}
