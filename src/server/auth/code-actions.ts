"use server";
/**
 * The emailed login code (Revision 4 step 2).
 *
 * signIn (actions.ts) checks the password; when this browser hasn't passed a code in the last
 * auth.loginCode.trustDays days it emails a code and redirects to ROUTES.loginCode. Until the
 * code is right the person is half logged in: the proxy keeps them on that page and the
 * database shows them nothing (no sd_ok claim; migration 32).
 */
import { redirect } from "next/navigation";
import { appConfig } from "@/config/app.config";
import { maskEmail, parseLoginCode } from "@/lib/auth/login-code";
import type { LoginCodeStatus } from "@/lib/auth/passkey-types";
import { ROUTES } from "@/lib/auth/routes";
import { JOIN_PARAM, isInviteToken, joinRoute } from "@/lib/partners/invite";
import { auditEvent } from "@/server/admin/audit";
import { createAdminClient } from "@/server/admin/supabase-admin";
import type { FormState } from "@/server/auth/actions";
import { currentLoginSession, hashLoginCode, markFullyLoggedIn, sendLoginCode } from "@/server/auth/full-login";
import { clientIp, isLockedOut, recordAttempt } from "@/server/auth/lockout";
import { loginFinished } from "@/server/auth/login-finished";
import { createSupabaseServerClient } from "@/server/supabase/server-client";

const LOCKED_MESSAGE = "Too many failed attempts. Please wait a while and try again.";
const SERVER_ERROR = "Something went wrong on our side. Please try again.";

/** The half login this page belongs to; anyone else goes to the login page. */
async function halfLogin() {
  const supabase = await createSupabaseServerClient();
  const session = await currentLoginSession(supabase);
  if (!session) redirect(ROUTES.login);
  if (session.full) redirect(ROUTES.home);
  return { supabase, session };
}

/** For the code page. */
export async function loginCodeStatus(): Promise<LoginCodeStatus> {
  const { session } = await halfLogin();
  const { maxTries, resendSec } = appConfig.auth.loginCode;
  const { data, error } = await createAdminClient()
    .rpc("login_code_status", { p_session: session.sessionId, p_max_tries: maxTries, p_resend_sec: resendSec })
    .single<{ waiting: boolean; resend_in_sec: number }>();
  if (error) throw new Error(`login_code_status failed: ${error.message}`);
  return { maskedEmail: maskEmail(session.email), resendInSec: data.resend_in_sec, codeWaiting: data.waiting };
}

/** Form field "code" (digits; spaces forgiven). Right code → redirect into the app. */
export async function verifyLoginCode(_prev: FormState, form: FormData): Promise<FormState> {
  const { supabase, session } = await halfLogin();
  const { length, maxTries } = appConfig.auth.loginCode;
  const code = parseLoginCode(form.get("code"), length);
  if (!code) return { error: `Enter the ${length}-digit code from the email.` };

  const ip = await clientIp();
  if (await isLockedOut(session.email, ip)) {
    await auditEvent("login_failed", { userId: session.userId, extra: { step: "code", reason: "locked" } });
    return { error: LOCKED_MESSAGE };
  }
  const { data, error } = await createAdminClient().rpc("login_code_check", {
    p_session: session.sessionId,
    p_code_hash: hashLoginCode(session.sessionId, code),
    p_max_tries: maxTries,
  });
  if (error) return { error: SERVER_ERROR };
  const result = data as "ok" | "wrong" | "used_up" | "expired" | "none";
  // Only a wrong guess counts towards the lockout (an old code isn't a guess).
  if (result === "ok" || result === "wrong" || result === "used_up") {
    await recordAttempt(session.email, ip, "code", result === "ok");
  }
  if (result !== "ok") {
    await auditEvent("login_failed", { userId: session.userId, extra: { step: "code", reason: result } });
    if (result === "wrong") return { error: "That code didn't work. Check the newest email and try again." };
    if (result === "used_up") return { error: "Too many wrong codes. Send a new code and try again." };
    return { error: "This code has expired. Send a new code." };
  }

  await markFullyLoggedIn(supabase, session, "code");
  await loginFinished(session.userId, session.email, { first_name: session.firstName }, "code");
  const token = form.get(JOIN_PARAM);
  redirect(isInviteToken(token) ? joinRoute(token) : ROUTES.homeAfterLogin);
}

/** "Send a New Code". */
export async function resendLoginCode(): Promise<{ ok: true } | { ok: false; error: string }> {
  const { session } = await halfLogin();
  const sent = await sendLoginCode(session);
  if (sent === "sent") return { ok: true };
  if (sent === "wait") return { ok: false, error: "A code was just sent. Please wait a moment before asking for another." };
  return { ok: false, error: "We couldn't send the email. Please try again in a minute." };
}

/** "Use a different account": ends the half-finished login, back to the login page. */
export async function cancelLoginCode(): Promise<void> {
  const supabase = await createSupabaseServerClient();
  const session = await currentLoginSession(supabase);
  if (session && !session.full) {
    await createAdminClient().rpc("login_code_forget", { p_session: session.sessionId });
    await supabase.auth.signOut({ scope: "local" });
  }
  redirect(ROUTES.login);
}
