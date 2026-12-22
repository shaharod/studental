/**
 * L3 constants the BROWSER needs too (no config import here, so the browser code stays small).
 */

/** The sign-up box "I accept the Privacy Policy and Terms". */
export const CONSENT_FIELD = "acceptLegal";
export const CONSENT_MISSING = "Please accept the Privacy Policy and Terms to create an account.";
export function consentGiven(value: FormDataEntryValue | null): boolean {
  return value === "on";
}

/** Delete My Account: the person types this word (and their password) to confirm. */
export const DELETE_WORD = "DELETE";
