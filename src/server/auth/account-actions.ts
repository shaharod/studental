"use server";
/**
 * L2 + L3 server actions: Forgot Password, Reset Password, accepting a new Privacy Policy / Terms
 * version, Download My Data and Delete My Account.
 *
 * Forgot Password says on the page when no account has the email (user's choice, 2026-12-31).
 */
import { createClient } from "@supabase/supabase-js";
import { getT } from "@/lib/i18n/server";
import { redirect } from "next/navigation";
import { appConfig, legalVersion } from "@/config/app.config";
import { DELETE_WORD, forgotPasswordSchema, RESET_LINK_NEEDED, resetPasswordSchema } from "@/lib/auth/account-forms";
import { ROUTES } from "@/lib/auth/routes";
import type { ActionResult } from "@/lib/calendar/types";
import { publicEnv } from "@/lib/env-public";
import { auditEvent } from "@/server/admin/audit";
import { deleteAppData, deleteAuthUser } from "@/server/admin/delete-user";
import { clientIp, isLockedOut, recordAttempt } from "@/server/auth/lockout";
import { siteOrigin } from "@/server/auth/origin";
import { emailSendAllowed } from "@/server/auth/email-guard";
import { accountExists } from "@/server/admin/rate-limit";
import { cameFromFreshResetLink, requireUser } from "@/server/auth/session";
import { createSupabaseServerClient } from "@/server/supabase/server-client";

/** `email`: what was typed, kept in the field after an error. */
type FormState = { error?: string; email?: string } | undefined;


// ---------------------------------------------------------------------------
// Forgot Password → an email with a link → Reset Password
// ---------------------------------------------------------------------------
export async function requestPasswordReset(_prev: FormState, form: FormData): Promise<FormState> {
  const parsed = forgotPasswordSchema.safeParse({ email: form.get("email") });
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? (await getT()).errors.validEmail };
  const { email } = parsed.data;
  // Counted before the account check, so nobody can test many addresses from one place (per-visitor limit).
  // Forgot Password has its own count per address, apart from sign-up emails (migration 44).
  if (!(await emailSendAllowed(email, "reset"))) return { error: (await getT()).errors.tooManyEmails };
  // User's choice (2026-12-31): say it on the page when no account has this email.
  if (!(await accountExists(email))) return { error: (await getT()).errors.noAccountFor(email), email };
  // A locked-out account still gets the email: choosing a new password is the way out of a lockout.
  const supabase = await createSupabaseServerClient();
  const origin = await siteOrigin();
  // The default email (no custom template) links back with a code; ours with a token_hash. Both land on authConfirm.
  const { error } = await supabase.auth.resetPasswordForEmail(email, {
    redirectTo: `${origin}${ROUTES.authConfirm}?next=${encodeURIComponent(ROUTES.resetPassword)}`,
  });
  if (error) {
    console.error(`password reset email failed: ${error.code ?? error.status} ${error.message}`);
    return { error: (await getT()).errors.emailNotSent, email };
  }
  await auditEvent("password_reset_request", { email });
  redirect(`${ROUTES.checkEmail}?for=reset`);
}

export async function setNewPassword(_prev: FormState, form: FormData): Promise<FormState> {
  const parsed = resetPasswordSchema.safeParse({ password: form.get("password"), confirm: form.get("confirm") });
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? (await getT()).errors.checkPassword };
  const user = await requireUser();
  // L6 M3: only right after a reset-email link, never from just any logged-in session.
  if (!(await cameFromFreshResetLink())) return { error: RESET_LINK_NEEDED };
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.auth.updateUser({ password: parsed.data.password });
  if (error) {
    if (error.code === "same_password") return { error: (await getT()).errors.samePassword };
    if (error.code === "weak_password") return { error: (await getT()).errors.weakPassword };
    return { error: (await getT()).common.serverUnreachable };
  }
  await auditEvent("password_change", { userId: user.id });
  // Anyone else who was logged in with the old password is logged out (this device stays in).
  await supabase.auth.signOut({ scope: "others" });
  redirect(ROUTES.homeAfterLogin);
}

// ---------------------------------------------------------------------------
// A new version of the Privacy Policy and Terms (the consent gate in the app)
// ---------------------------------------------------------------------------
export async function acceptLegal(): Promise<ActionResult> {
  await requireUser();
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.rpc("accept_legal", { p_version: legalVersion(appConfig) });
  return error ? { ok: false, error: (await getT()).common.serverUnreachable } : { ok: true, data: null };
}

// ---------------------------------------------------------------------------
// Download My Data: what the server keeps about me (the browser adds names from this device)
// ---------------------------------------------------------------------------
export async function getMyDataExport(): Promise<ActionResult<Record<string, unknown>>> {
  const user = await requireUser();
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.rpc("my_data_export");
  if (error || !data) return { ok: false, error: (await getT()).common.serverUnreachable };
  await auditEvent("export", { userId: user.id, extra: { what: "my_data" } });
  return { ok: true, data: data as Record<string, unknown> };
}

// ---------------------------------------------------------------------------
// Delete My Account
// ---------------------------------------------------------------------------

/**
 * Checks the password again (without touching this device's login), then removes everything:
 * the app's data (delete_my_account, server only since migration 30), then the login record (admin API).
 * On success the browser wipes this device and goes to the login page.
 */
export async function deleteMyAccount(password: string, confirmWord: string): Promise<ActionResult> {
  const user = await requireUser();
  if (confirmWord.trim() !== DELETE_WORD) return { ok: false, error: (await getT()).errors.typeToConfirm(DELETE_WORD) };
  if (!password || password.length > 128) return { ok: false, error: (await getT()).errors.wrongPassword };

  const ip = await clientIp();
  if (await isLockedOut(user.email, ip)) return { ok: false, error: (await getT()).errors.locked };
  // A separate client that keeps nothing: checking the password must not change this device's login.
  const check = createClient(publicEnv.NEXT_PUBLIC_SUPABASE_URL, publicEnv.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data: checked, error: wrong } = await check.auth.signInWithPassword({ email: user.email, password });
  await recordAttempt(user.email, ip, "password", !wrong);
  if (wrong || checked.user?.id !== user.id) return { ok: false, error: (await getT()).errors.wrongPassword };
  await check.auth.signOut({ scope: "local" }); // ends the check's own session

  // Logged first: afterwards the audit log keeps only the id, which no longer maps to anyone.
  await auditEvent("account_delete", { userId: user.id });
  // L6 L3: the database part runs only from here (server only), after the password check.
  if (!(await deleteAppData(user.id))) return { ok: false, error: (await getT()).common.serverUnreachable };
  const supabase = await createSupabaseServerClient();
  // This device's login cookies go (the login record's removal ends every other session).
  await supabase.auth.signOut({ scope: "local" });
  if (!(await deleteAuthUser(user.id))) {
    console.error("[delete account] app data removed, but the login record was not:", user.id);
    return { ok: false, error: (await getT()).common.serverUnreachable };
  }
  return { ok: true, data: null };
}
