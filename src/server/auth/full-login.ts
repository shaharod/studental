/**
 * "Fully logged in" (Revision 4 step 2; migration 32). A right password alone gives a HALF
 * login: Supabase made a session, but its token has no `sd_ok` claim, so the database shows
 * nothing and the proxy keeps the person on the code page. This file finishes a login:
 *   markFullyLoggedIn(how) → the session goes into private.verified_sessions, then the token is
 *   renewed so the access-token hook adds sd_ok.
 * Server only. Uses the admin client for the private tables (no user may write them).
 */
import "server-only";
import { createHash, getRandomValues } from "node:crypto";
import { headers } from "next/headers";
import { appConfig } from "@/config/app.config";
import { getT } from "@/lib/i18n/server";
import { makeLoginCode } from "@/lib/auth/login-code";
import { ROUTES } from "@/lib/auth/routes";
import { loginCodeEmail } from "@/lib/email/login-code";
import { describeDevice } from "@/lib/email/new-login";
import { createAdminClient } from "@/server/admin/supabase-admin";
import { browserIdHash } from "@/server/admin/audit";
import { siteOrigin } from "@/server/auth/origin";
import { sendEmail } from "@/server/email/send";
import { createSupabaseServerClient } from "@/server/supabase/server-client";

type Supabase = Awaited<ReturnType<typeof createSupabaseServerClient>>;

export type LoginSession = {
  userId: string;
  sessionId: string;
  email: string;
  firstName: string;
  /** Already fully logged in (the token has sd_ok). */
  full: boolean;
};

/** The current login, half or full, from the verified token. null = not logged in. */
export async function currentLoginSession(supabase: Supabase): Promise<LoginSession | null> {
  const { data } = await supabase.auth.getClaims();
  const c = data?.claims;
  if (!c?.sub || typeof c.session_id !== "string") return null;
  const meta = (c.user_metadata ?? {}) as Record<string, unknown>;
  return {
    userId: c.sub,
    sessionId: c.session_id,
    email: String(c.email ?? ""),
    firstName: typeof meta.first_name === "string" ? meta.first_name : "",
    full: c.sd_ok === true,
  };
}

export type FullHow = "code" | "trusted" | "passkey" | "signup";

/**
 * Finishes the login: this session counts as fully logged in from now on. how = "code" also
 * trusts this browser for auth.loginCode.trustDays days. Renews the token (cookies) so it
 * carries sd_ok. Throws when the database refuses (the caller shows a general error).
 */
export async function markFullyLoggedIn(supabase: Supabase, s: LoginSession, how: FullHow): Promise<void> {
  const browser = how === "code" ? await browserIdHash(true) : null;
  const { error } = await createAdminClient().rpc("login_mark_verified", {
    p_session: s.sessionId,
    p_user: s.userId,
    p_how: how,
    p_browser_hash: browser,
  });
  if (error) throw new Error(`login_mark_verified failed: ${error.message}`);
  const { error: refreshError } = await supabase.auth.refreshSession();
  if (refreshError) throw new Error(`refresh after login failed: ${refreshError.message}`);
}

/** Did this browser pass the code within auth.loginCode.trustDays days? */
export async function browserIsTrusted(userId: string): Promise<boolean> {
  const browser = await browserIdHash(false);
  if (!browser) return false;
  const { data, error } = await createAdminClient().rpc("login_browser_trusted", {
    p_user: userId,
    p_browser_hash: browser,
    p_days: appConfig.auth.loginCode.trustDays,
  });
  if (error) throw new Error(`login_browser_trusted failed: ${error.message}`);
  return data === true;
}

export function hashLoginCode(sessionId: string, code: string): string {
  return createHash("sha256").update(`login-code:${sessionId}:${code}`).digest("hex");
}

/**
 * Makes a new code for this half login and emails it. "wait" = one was sent less than
 * resendSec ago (nothing sent). "failed" = the email didn't go out.
 */
export async function sendLoginCode(s: LoginSession): Promise<"sent" | "wait" | "failed"> {
  const { length, validMin, resendSec } = appConfig.auth.loginCode;
  const code = makeLoginCode(length, (a) => getRandomValues(a));
  const { data, error } = await createAdminClient().rpc("login_code_save", {
    p_session: s.sessionId,
    p_user: s.userId,
    p_code_hash: hashLoginCode(s.sessionId, code),
    p_valid_min: validMin,
    p_resend_sec: resendSec,
  });
  if (error) throw new Error(`login_code_save failed: ${error.message}`);
  if (data === "wait") return "wait";
  // Before the login is complete: the language of this browser (cookie / Accept-Language).
  const t = await getT();
  const message = loginCodeEmail(
    {
      firstName: s.firstName,
      code,
      validMin,
      device: describeDevice((await headers()).get("user-agent"), t.email),
      forgotUrl: `${await siteOrigin()}${ROUTES.forgotPassword}`,
    },
    t.email,
  );
  // Awaited (not after()): the person is waiting for this email on the next screen.
  return (await sendEmail({ to: s.email, ...message })) ? "sent" : "failed";
}
