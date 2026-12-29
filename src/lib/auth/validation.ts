/**
 * Form input rules, shared by the server actions and the tests.
 * The server always re-checks; browser checks are only for convenience.
 */
import { z } from "@/lib/zod";
import { appConfig } from "@/config/app.config";
import { en as authEn } from "@/lib/i18n/messages/auth";
import { en as commonEn } from "@/lib/i18n/messages/common";

/** The rules' messages: t.auth.validation + t.common.requiredMissing (English by default). */
export type ValidationTexts = typeof authEn.validation & { requiredMissing: string };
const EN: ValidationTexts = { ...authEn.validation, requiredMissing: commonEn.requiredMissing };

// Mirrors the Supabase password policy (supabase/config.jsonc: minimum_password_length,
// password_requirements = lower_upper_letters_digits), so users get a clear message early.
const PASSWORD_MIN_LENGTH = appConfig.auth.passwordMinLength;

const NAME_MAX = appConfig.profile.nameMaxLength;
/** A name part: spaces trimmed, runs of spaces made one. */
const namePart = z.string().transform((s) => s.trim().replace(/\s+/g, " "));

/** @deprecated use t.auth.validation.nameLetters */
export const NAME_LETTERS_ONLY = EN.nameLetters;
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

/**
 * All form schemas, with messages in one language. Server actions: `validationSchemas(
 * { ...t.auth.validation, requiredMissing: t.common.requiredMissing })`.
 */
export function validationSchemas(t: ValidationTexts = EN) {
  const email = z.string().trim().toLowerCase().pipe(z.email({ error: t.email }));
  const passwordSchema = z
    .string()
    .min(PASSWORD_MIN_LENGTH, { error: t.passwordMin(PASSWORD_MIN_LENGTH) })
    .max(128)
    .regex(/[a-z]/, { error: t.lowercase })
    .regex(/[A-Z]/, { error: t.uppercase })
    .regex(/\d/, { error: t.digit });
  const namePartRules = z
    .string()
    .min(1, { error: t.requiredMissing })
    .max(NAME_MAX, { error: t.nameMax(NAME_MAX) })
    .regex(NAME_RE, { error: t.nameLetters });
  const firstNameSchema = namePart.pipe(namePartRules);
  const lastNameSchema = namePart.pipe(namePartRules);
  return {
    passwordSchema,
    firstNameSchema,
    lastNameSchema,
    /** My name, when I change it (Account Settings). */
    nameSchema: z.object({ firstName: firstNameSchema, lastName: lastNameSchema }),
    signUpSchema: z.object({ firstName: firstNameSchema, lastName: lastNameSchema, email, password: passwordSchema }),
    signInSchema: z.object({ email, password: z.string().min(1).max(128) }),
  };
}

// English schemas (the old exports): kept until every caller passes its language.
const english = validationSchemas();
export const passwordSchema = english.passwordSchema;
export const firstNameSchema = english.firstNameSchema;
export const lastNameSchema = english.lastNameSchema;
export const nameSchema = english.nameSchema;
export const signUpSchema = english.signUpSchema;
export const signInSchema = english.signInSchema;
