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
