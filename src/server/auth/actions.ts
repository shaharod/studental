"use server";
/**
 * Server actions for sign-up, password login and logout. Passkey login: passkey-actions.ts;
 * the emailed code after a password: code-actions.ts (Revision 4 step 2).
 * "use server" means: these functions run only on the server. A form in the
 * browser calls them, but their code and the secret key never reach the browser.
 *
 * Error messages are deliberately vague ("Wrong email or password") so an
 * attacker can't learn which accounts exist.
 */
import { redirect } from "next/navigation";
import { after } from "next/server";
import { getLocale, getT } from "@/lib/i18n/server";
import { appConfig, legalVersion } from "@/config/app.config";
import { CONSENT_FIELD, CONSENT_MISSING, consentGiven } from "@/lib/auth/account-forms";
import { ROUTES } from "@/lib/auth/routes";
import { auditEvent } from "@/server/admin/audit";
import { siteOrigin } from "@/server/auth/origin";
import { JOIN_PARAM, isInviteToken, joinRoute } from "@/lib/partners/invite";
import { signInSchema, signUpSchema } from "@/lib/auth/validation";
import { clientIp, isLockedOut, recordAttempt } from "@/server/auth/lockout";
import { emailSendAllowed } from "@/server/auth/email-guard";
import { loginFinished } from "@/server/auth/login-finished";
import { existingAccountEmail } from "@/lib/email/existing-account";
import { sendEmail } from "@/server/email/send";
import { browserIsTrusted, currentLoginSession, markFullyLoggedIn, sendLoginCode } from "@/server/auth/full-login";
import { createSupabaseServerClient } from "@/server/supabase/server-client";

/** What a form gets back: an error to show, or nothing. */
export type FormState = { error?: string } | undefined;

/** After login or sign-up: back to the invite link that sent me here, if any. */
function joinTarget(form: FormData): string | null {
  const token = form.get(JOIN_PARAM);
  return isInviteToken(token) ? joinRoute(token) : null;
}



async function firstIssue(error: { issues: { message: string }[] }): Promise<string> {
  return error.issues[0]?.message ?? (await getT()).errors.checkForm;
}

// ---------------------------------------------------------------------------
// Sign-up
// ---------------------------------------------------------------------------
export async function signUp(_prev: FormState, form: FormData): Promise<FormState> {
  const parsed = signUpSchema.safeParse({
    firstName: form.get("firstName"),
    lastName: form.get("lastName"),
    email: form.get("email"),
    password: form.get("password"),
  });
  if (!parsed.success) return { error: await firstIssue(parsed.error) };
  // L3: the Privacy Policy and Terms box; its version is saved with the time (migration 28).
  if (!consentGiven(form.get(CONSENT_FIELD))) return { error: CONSENT_MISSING };
  // L6 M2: sign-up sends a confirmation email; strangers can't use it to flood an inbox.
  if (!(await emailSendAllowed(parsed.data.email, "signup"))) return { error: (await getT()).errors.tooManyEmails };

  const supabase = await createSupabaseServerClient();
  const origin = await siteOrigin();
  const { data, error } = await supabase.auth.signUp({
    email: parsed.data.email,
    password: parsed.data.password,
    options: {
      data: {
        first_name: parsed.data.firstName,
        last_name: parsed.data.lastName,
        legal_version: legalVersion(appConfig),
        // HE: the language the sign-up page was in (migration 41 copies it into profiles.locale;
        // the Supabase email templates read it as .Data.locale).
        locale: await getLocale(),
      },
      // With email confirmation on (online): the link in the email comes back here.
      emailRedirectTo: `${origin}${ROUTES.authConfirm}`,
    },
  });
  // The email already has an account (2026-12-31). With email confirmation on (online) Supabase answers
  // like a new sign-up but with no identities; off (locally) it says user_already_exists. Either way the
  // page shows "check your email" as for a new sign-up, and that inbox gets "You already have an account".
  if (error?.code === "user_already_exists" || (!error && data.user && data.user.identities?.length === 0)) {
    await sendExistingAccountEmail(parsed.data.email);
    redirect(`${ROUTES.checkEmail}?for=signup`);
  }
  // A server-side failure (e.g. the confirmation email couldn't be sent) is not the person's fault.
  if (error && (error.status ?? 0) >= 500) return { error: (await getT()).errors.signupServer };
  if (error) return { error: (await getT()).errors.signupFailed };
  if (data.user) await auditEvent("sign_up", { userId: data.user.id });

  // Email confirmation on: no login yet; the person confirms from the email first (the link
  // logs them in fully: it proves the email, like the code does).
  if (!data.session) redirect(`${ROUTES.checkEmail}?for=signup`);
  // Email confirmation off (locally): this new browser is fully logged in right away.
  const session = await currentLoginSession(supabase);
  if (!session) return { error: (await getT()).errors.signupServer };
  await markFullyLoggedIn(supabase, session, "signup");
  redirect(joinTarget(form) ?? ROUTES.home);
}

// ---------------------------------------------------------------------------
// Login (step 1 of 2: password)
// ---------------------------------------------------------------------------
export async function signIn(_prev: FormState, form: FormData): Promise<FormState> {
  const parsed = signInSchema.safeParse({ email: form.get("email"), password: form.get("password") });
  if (!parsed.success) return { error: (await getT()).errors.wrongLogin };
  const { email, password } = parsed.data;

  const ip = await clientIp();
  if (await isLockedOut(email, ip)) {
    await auditEvent("login_failed", { email, extra: { step: "password", reason: "locked" } });
    return { error: (await getT()).errors.locked };
  }

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.auth.signInWithPassword({ email, password });
  await recordAttempt(email, ip, "password", !error);
  if (error) {
    await auditEvent("login_failed", { email, extra: { step: "password" } });
    // Email confirmation on (online): the account exists but its email isn't confirmed yet.
    if (error.code === "email_not_confirmed") return { error: (await getT()).errors.notConfirmed };
    return { error: (await getT()).errors.wrongLogin };
  }
  // The password was right. A browser that passed the code in the last trustDays days goes
  // straight in; any other gets a code by email first (a half login until then).
  const session = await currentLoginSession(supabase);
  if (!session) return { error: (await getT()).errors.serverSide };
  if (await browserIsTrusted(session.userId)) {
    await markFullyLoggedIn(supabase, session, "trusted");
    // Logged (L4); a new device is told about by email (L2).
    await loginFinished(session.userId, email, data.user.user_metadata, "password");
    redirect(joinTarget(form) ?? ROUTES.homeAfterLogin);
  }
  const sent = await sendLoginCode(session);
  if (sent === "failed") {
    await supabase.auth.signOut({ scope: "local" });
    return { error: (await getT()).errors.codeNotSent };
  }
  const join = joinTarget(form) ? `?${JOIN_PARAM}=${encodeURIComponent(String(form.get(JOIN_PARAM)))}` : "";
  redirect(`${ROUTES.loginCode}${join}`);
}

// ---------------------------------------------------------------------------
// Logout
// ---------------------------------------------------------------------------
export async function signOut(): Promise<void> {
  const supabase = await createSupabaseServerClient();
  await supabase.auth.signOut({ scope: "local" });
  redirect(ROUTES.login);
}

/** Ends every session of this user, on all devices. */
export async function signOutEverywhere(): Promise<void> {
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase.auth.getClaims();
  if (data?.claims?.sub) await auditEvent("logout_all", { userId: data.claims.sub });
  // Every device of mine stops getting notifications (N1), while I'm still logged in to say so.
  await supabase.rpc("delete_my_push_subscriptions");
  await supabase.auth.signOut({ scope: "global" });
  redirect(`${ROUTES.login}?reason=everywhere`);
}

/** "You already have a Studental account", in this page's language, sent after the page has answered. */
async function sendExistingAccountEmail(email: string): Promise<void> {
  const [t, origin] = await Promise.all([getT(), siteOrigin()]);
  const message = existingAccountEmail(
    { loginUrl: `${origin}${ROUTES.login}`, forgotUrl: `${origin}${ROUTES.forgotPassword}` },
    t.email,
  );
  after(() => sendEmail({ to: email, ...message }));
}
