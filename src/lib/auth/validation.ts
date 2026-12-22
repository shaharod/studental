/**
 * Form input rules, shared by the server actions and the tests.
 * The server always re-checks; browser checks are only for convenience.
 */
import { REQUIRED_MISSING } from "@/lib/form-messages";
import { z } from "@/lib/zod";
import { appConfig } from "@/config/app.config";

// Mirrors the Supabase password policy (supabase/config.jsonc: minimum_password_length,
// password_requirements = lower_upper_letters_digits), so users get a clear message early.
const PASSWORD_MIN_LENGTH = appConfig.auth.passwordMinLength;

const email = z.string().trim().toLowerCase().pipe(z.email({ error: "Enter a valid email address." }));

export const passwordSchema = z
  .string()
  .min(PASSWORD_MIN_LENGTH, { error: `Use at least ${PASSWORD_MIN_LENGTH} characters.` })
  .max(128)
  .regex(/[a-z]/, { error: "Include a lowercase letter." })
  .regex(/[A-Z]/, { error: "Include an uppercase letter." })
  .regex(/\d/, { error: "Include a digit." });

const NAME_MAX = appConfig.profile.nameMaxLength;
/** A name part: spaces trimmed, runs of spaces made one. */
const namePart = z.string().transform((s) => s.trim().replace(/\s+/g, " "));

export const NAME_LETTERS_ONLY = "Use letters only (spaces, hyphens and apostrophes are fine).";
const escapeForClass = (chars: string) => chars.replace(/[\\\]^-]/g, "\\$&");
/**
 * Anti-scam (M5 L1): a name is letters in any language (with their accents and vowel marks),
 * starting with a letter, plus only the separators in config (text.nameSeparators). No digits,
 * dots, slashes or @, so a name can't carry a link or a phone number. The database checks the
 * same (migration 27, private.clean_name).
 */
export function nameRegex(separators: string = appConfig.text.nameSeparators): RegExp {
  return new RegExp(`^\\p{L}[\\p{L}\\p{M}\\u200C\\u200D${escapeForClass(separators)}]*$`, "u");
}
const NAME_RE = nameRegex();
const namePartRules = z
  .string()
  .min(1, { error: REQUIRED_MISSING })
  .max(NAME_MAX, { error: `Use at most ${NAME_MAX} characters.` })
  .regex(NAME_RE, { error: NAME_LETTERS_ONLY });
export const firstNameSchema = namePart.pipe(namePartRules);
export const lastNameSchema = namePart.pipe(namePartRules);

/** My name, when I change it (Account Settings). */
export const nameSchema = z.object({ firstName: firstNameSchema, lastName: lastNameSchema });

export const signUpSchema = z.object({
  firstName: firstNameSchema,
  lastName: lastNameSchema,
  email,
  password: passwordSchema,
});

export const signInSchema = z.object({
  email,
  password: z.string().min(1).max(128),
});

/** A 6-digit code from the authenticator app (spaces allowed, e.g. "123 456"). */
export const totpCodeSchema = z.object({
  code: z
    .string()
    .transform((s) => s.replace(/\s/g, ""))
    .pipe(z.string().regex(/^\d{6}$/, { error: "Enter the 6-digit code from your authenticator app." })),
});
