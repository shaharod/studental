/**
 * L2 + L3 form rules and small decisions (pure, shared by the server and the tests):
 * Forgot Password, Reset Password, the sign-up consent box, where an email link lands, and the
 * Delete My Account confirmation.
 */
import { z } from "@/lib/zod";
import { passwordSchema } from "./validation";
import { ROUTES } from "./routes";

export { CONSENT_FIELD, CONSENT_MISSING, DELETE_WORD, consentGiven } from "./account-constants";

export const forgotPasswordSchema = z.object({
  email: z.string().trim().toLowerCase().pipe(z.email({ error: "Enter a valid email address." })),
});

export const PASSWORDS_DIFFER = "The two passwords are not the same.";

export const resetPasswordSchema = z
  .object({ password: passwordSchema, confirm: z.string() })
  .refine((v) => v.password === v.confirm, { error: PASSWORDS_DIFFER, path: ["confirm"] });


/** The kinds of email link Supabase sends (token_hash links, supabase/templates/*). */
export type EmailLinkType = "email" | "signup" | "recovery" | "email_change" | "invite" | "magiclink";
const LINK_TYPES = new Set<string>(["email", "signup", "recovery", "email_change", "invite", "magiclink"]);
export function emailLinkType(value: string | null): EmailLinkType | null {
  return value && LINK_TYPES.has(value) ? (value as EmailLinkType) : null;
}

/** Why a check-email page is shown (?for=…). */
export type CheckEmailFor = "signup" | "reset";

/** Login page notices (?reason=…) added by L2/L3. */
export const ACCOUNT_NOTICES = {
  deleted: "Your account was deleted. Thank you for using Studental.",
  link: "That link has expired or was already used. Please ask for a new one.",
  confirmed: "Your email is confirmed. Please log in.",
} as const;

/**
 * Where a confirmed email link goes next. Only our own pages: `next` (from the link) is used only
 * if it is Reset Password, so a link can't send anyone to another site.
 */
export function afterEmailLink(type: EmailLinkType | null, next: string | null): string {
  if (type === "recovery" || next === ROUTES.resetPassword) return ROUTES.resetPassword;
  if (type === "email_change") return "/account?changed=email";
  return ROUTES.homeAfterLogin;
}

/** How a login was made, as Supabase writes it in the login token (`amr` claim). */
export type AmrEntry = { method?: unknown; timestamp?: unknown };

/** Login methods that come from an email link (the reset link logs in with one of these). */
const EMAIL_LINK_METHODS = new Set(["recovery", "otp"]);

/**
 * L6 M3: Choose a New Password only right after a reset-email link: the login was made by an
 * email link within `windowMin` minutes. A login with a password (or a stolen session) doesn't count.
 */
export function cameFromRecentEmailLink(amr: unknown, nowSec: number, windowMin: number): boolean {
  if (!Array.isArray(amr)) return false;
  return amr.some((e: AmrEntry) => {
    if (typeof e?.method !== "string" || !EMAIL_LINK_METHODS.has(e.method)) return false;
    const at = typeof e.timestamp === "number" ? e.timestamp : NaN;
    return at <= nowSec + 60 && nowSec - at <= windowMin * 60;
  });
}

/** Shown on Choose a New Password when it wasn't opened from a fresh reset link. */
export const RESET_LINK_NEEDED =
  "This page works only right after you open the link in a password-reset email. To change your password, log out and use Forgot Password on the login page.";
