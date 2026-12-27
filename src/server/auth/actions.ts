"use server";
/**
 * Server actions for sign-up, login, 2FA and logout.
 * "use server" means: these functions run only on the server. A form in the
 * browser calls them, but their code and the secret key never reach the browser.
 *
 * Error messages are deliberately vague ("Wrong email or password") so an
 * attacker can't learn which accounts exist.
 */
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { after } from "next/server";
import { appConfig } from "@/config/app.config";
import { CONSENT_FIELD, CONSENT_MISSING, consentGiven } from "@/lib/auth/account-forms";
import { ROUTES } from "@/lib/auth/routes";
import { describeDevice, newLoginEmail } from "@/lib/email/new-login";
import { auditEvent, auditLogin } from "@/server/admin/audit";
import { siteOrigin } from "@/server/auth/origin";
import { sendEmail } from "@/server/email/send";
import { JOIN_PARAM, isInviteToken, joinRoute } from "@/lib/partners/invite";
import { signInSchema, signUpSchema, totpCodeSchema } from "@/lib/auth/validation";
import { clientIp, isLockedOut, recordAttempt } from "@/server/auth/lockout";
import { emailSendAllowed } from "@/server/auth/email-guard";
import { createSupabaseServerClient } from "@/server/supabase/server-client";

/** What a form gets back: an error to show, or nothing. */
export type FormState = { error?: string } | undefined;

/** After login or sign-up: back to the invite link that sent me here, if any. */
function joinTarget(form: FormData): string | null {
  const token = form.get(JOIN_PARAM);
  return isInviteToken(token) ? joinRoute(token) : null;
}

const LOCKED_MESSAGE = "Too many failed attempts. Please wait a while and try again.";
const SIGNUP_SERVER_ERROR = "Something went wrong on our side, so the account wasn't created. Please try again later.";
const NOT_CONFIRMED_MESSAGE = "Please confirm your email first: open the link in the email we sent you (check the spam folder too).";

/**
 * A login is complete: write it to the audit log (L4) and, from a device not seen before, send
 * "New login to your account" (L2). The email goes out after the page has answered.
 */
async function loginFinished(userId: string, email: string, meta: Record<string, unknown> | undefined): Promise<void> {
  const { newDevice } = await auditLogin(userId, { step: "password" });
  if (!newDevice || !appConfig.email.newLoginOn || !email) return;
  const userAgent = (await headers()).get("user-agent");
  const origin = await siteOrigin();
  const { calendar, i18n } = appConfig;
  const message = newLoginEmail({
    firstName: typeof meta?.first_name === "string" ? meta.first_name : "",
    when: new Date(),
    device: describeDevice(userAgent),
    timeZone: calendar.timeZone,
    formatLocale: i18n.formatLocale[i18n.defaultLocale],
    forgotUrl: `${origin}${ROUTES.forgotPassword}`,
    accountUrl: `${origin}/account`,
  });
  after(() => sendEmail({ to: email, ...message }));
}

const TOO_MANY_EMAILS = "Too many tries from here. Please wait an hour and try again.";

function firstIssue(error: { issues: { message: string }[] }): string {
  return error.issues[0]?.message ?? "Please check the form.";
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
  if (!parsed.success) return { error: firstIssue(parsed.error) };
  // L3: the Privacy Policy and Terms box; its version is saved with the time (migration 28).
  if (!consentGiven(form.get(CONSENT_FIELD))) return { error: CONSENT_MISSING };
  // L6 M2: sign-up sends a confirmation email; strangers can't use it to flood an inbox.
  if (!(await emailSendAllowed(parsed.data.email))) return { error: TOO_MANY_EMAILS };

  const supabase = await createSupabaseServerClient();
  const origin = await siteOrigin();
  const { data, error } = await supabase.auth.signUp({
    email: parsed.data.email,
    password: parsed.data.password,
    options: {
      data: {
        first_name: parsed.data.firstName,
        last_name: parsed.data.lastName,
        legal_version: appConfig.legal.version,
      },
      // With email confirmation on (online): the link in the email comes back here.
      emailRedirectTo: `${origin}${ROUTES.authConfirm}`,
    },
  });
  // A server-side failure (e.g. the confirmation email couldn't be sent) is not the person's fault.
  if (error && (error.status ?? 0) >= 500) return { error: SIGNUP_SERVER_ERROR };
  if (error) return { error: "Could not create the account. Try a different email or a stronger password." };
  if (data.user) await auditEvent("sign_up", { userId: data.user.id });

  // Email confirmation on: no login yet; the person confirms from the email first.
  if (!data.session) redirect(`${ROUTES.checkEmail}?for=signup`);
  // The proxy sends the user to 2FA setup if 2FA is required, otherwise to the app.
  redirect(joinTarget(form) ?? ROUTES.home);
}

// ---------------------------------------------------------------------------
// Login (step 1 of 2: password)
// ---------------------------------------------------------------------------
export async function signIn(_prev: FormState, form: FormData): Promise<FormState> {
  const parsed = signInSchema.safeParse({ email: form.get("email"), password: form.get("password") });
  if (!parsed.success) return { error: "Wrong email or password." };
  const { email, password } = parsed.data;

  const ip = await clientIp();
  if (await isLockedOut(email, ip)) {
    await auditEvent("login_failed", { email, extra: { step: "password", reason: "locked" } });
    return { error: LOCKED_MESSAGE };
  }

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.auth.signInWithPassword({ email, password });
  await recordAttempt(email, ip, "password", !error);
  if (error) {
    await auditEvent("login_failed", { email, extra: { step: "password" } });
    // Email confirmation on (online): the account exists but its email isn't confirmed yet.
    if (error.code === "email_not_confirmed") return { error: NOT_CONFIRMED_MESSAGE };
    return { error: "Wrong email or password." };
  }
  // The password was right: logged (L4), and a new device is told about by email (L2), also with 2FA on.
  await loginFinished(data.user.id, email, data.user.user_metadata);

  // The proxy sends the user on to 2FA (if required) or into the app, where Home shows the welcome message.
  redirect(joinTarget(form) ?? ROUTES.homeAfterLogin);
}

// ---------------------------------------------------------------------------
// 2FA setup: create an authenticator factor and return its QR code
// ---------------------------------------------------------------------------
export type EnrollState =
  | { error?: string; factorId?: string; qrCode?: string; secret?: string }
  | undefined;

export async function startTotpEnroll(): Promise<EnrollState> {
  const supabase = await createSupabaseServerClient();

  // Remove half-finished setups (e.g. the page was reloaded before entering a code).
  const { data: factors } = await supabase.auth.mfa.listFactors();
  for (const f of factors?.all ?? []) {
    if (f.status === "unverified") await supabase.auth.mfa.unenroll({ factorId: f.id });
  }

  const { data, error } = await supabase.auth.mfa.enroll({
    factorType: "totp",
    friendlyName: `Authenticator ${new Date().toISOString().slice(0, 10)}`,
  });
  if (error || !data) return { error: "Could not start the authenticator setup. Please try again." };
  return { factorId: data.id, qrCode: data.totp.qr_code, secret: data.totp.secret };
}

// ---------------------------------------------------------------------------
// 2FA: check a code (used both to finish setup and at every login)
// ---------------------------------------------------------------------------
export async function verifyTotp(prev: EnrollState, form: FormData): Promise<EnrollState> {
  const parsed = totpCodeSchema.safeParse({ code: form.get("code") });
  if (!parsed.success) return { ...prev, error: firstIssue(parsed.error) };

  const supabase = await createSupabaseServerClient();
  const { data: claimsData } = await supabase.auth.getClaims();
  const email = String(claimsData?.claims?.email ?? "");
  if (!email) redirect(ROUTES.login);

  const ip = await clientIp();
  if (await isLockedOut(email, ip)) {
    await auditEvent("login_failed", { userId: claimsData?.claims?.sub, extra: { step: "totp", reason: "locked" } });
    await supabase.auth.signOut({ scope: "local" });
    return { error: LOCKED_MESSAGE };
  }

  // Setup passes the new factor's id; login uses the verified authenticator.
  let factorId = String(form.get("factorId") ?? "");
  if (!factorId) {
    const { data: factors } = await supabase.auth.mfa.listFactors();
    factorId = factors?.totp[0]?.id ?? "";
  }
  if (!factorId) redirect(ROUTES.mfaEnroll);

  const { error } = await supabase.auth.mfa.challengeAndVerify({ factorId, code: parsed.data.code });
  await recordAttempt(email, ip, "totp", !error);
  if (error) {
    await auditEvent("login_failed", { userId: claimsData?.claims?.sub, extra: { step: "totp" } });
    return { ...prev, error: "That code didn't work. Check the time on your phone and try again." };
  }

  // With 2FA on, the welcome message waits until here (the proxy dropped it on the way to the code page).
  redirect(ROUTES.homeAfterLogin);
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
