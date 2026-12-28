/**
 * Which pages need what. Pure functions, so they're easy to test.
 */
import { appConfig } from "@/config/app.config";
import { BOOKING_PATH_PREFIX } from "@/lib/app-routes";

export const ROUTES = {
  home: "/",
  login: "/login",
  signup: "/signup",
  mfaEnroll: "/mfa/enroll",
  mfaVerify: "/mfa/verify",
  /** Revision 4 step 2: the emailed 6-digit code after a password login. */
  loginCode: "/login/code",
  /** L2: ask for a reset link by email; then "check your email"; the link logs in and opens Reset Password. */
  forgotPassword: "/forgot-password",
  checkEmail: "/check-email",
  resetPassword: "/reset-password",
  /** Where email links land (sign-up confirmation, password reset): logs the person in. */
  authConfirm: appConfig.email.confirmPath,
  /** L3: public pages, logged in or not. */
  privacy: appConfig.legal.privacyPath,
  terms: appConfig.legal.termsPath,
  /** Where a finished login lands: Home, with the welcome message (stage E1). */
  homeAfterLogin: "/?welcome=1",
} as const;

/** The query parameter that makes Home show the welcome message once, right after a login. */
export const WELCOME_PARAM = "welcome";

/** Pages for people who are NOT logged in. */
const GUEST_ONLY = new Set<string>([ROUTES.login, ROUTES.signup, ROUTES.forgotPassword, ROUTES.checkEmail]);

/** Pages anyone may open, logged in or not, besides the booking pages. */
const OPEN_TO_ALL = new Set<string>([ROUTES.privacy, ROUTES.terms, ROUTES.authConfirm]);

/** Pages for people who logged in with a password but haven't finished 2FA. */
const MFA_PAGES = new Set<string>([ROUTES.mfaEnroll, ROUTES.mfaVerify]);

export type SessionState =
  | "anonymous" // not logged in
  | "needs_enroll" // logged in, no authenticator set up yet
  | "needs_verify" // logged in, authenticator exists, code not entered this session
  | "complete"; // logged in and passed 2FA (aal2)

/** Public pages anyone may open, logged in or not: the patient's booking page (M2-F), the Privacy
 *  Policy and Terms, and the page email links land on (L2/L3). */
export function isPublicPath(path: string): boolean {
  if (OPEN_TO_ALL.has(path)) return true;
  return path.startsWith(BOOKING_PATH_PREFIX) && path.length > BOOKING_PATH_PREFIX.length;
}

/** Where to send a visitor, or null to let them through. */
export function redirectFor(path: string, state: SessionState): string | null {
  if (isPublicPath(path)) return null;
  switch (state) {
    case "anonymous":
      return GUEST_ONLY.has(path) ? null : ROUTES.login;
    case "needs_enroll":
      return path === ROUTES.mfaEnroll ? null : ROUTES.mfaEnroll;
    case "needs_verify":
      return path === ROUTES.mfaVerify ? null : ROUTES.mfaVerify;
    case "complete":
      return GUEST_ONLY.has(path) || MFA_PAGES.has(path) ? ROUTES.home : null;
  }
}

/** Decide the session state from Supabase's assurance levels. */
export function sessionStateFrom(
  loggedIn: boolean,
  currentLevel: string | null,
  nextLevel: string | null,
  requireMfa: boolean,
): SessionState {
  if (!loggedIn) return "anonymous";
  if (!requireMfa || currentLevel === "aal2") return "complete";
  // nextLevel is aal2 only when the user has a verified authenticator.
  return nextLevel === "aal2" ? "needs_verify" : "needs_enroll";
}

/** True when the user has been inactive for longer than the timeout. */
/**
 * What the proxy does with the "last activity" cookie on one request:
 * "set" it to now, "delete" it, or "keep" it as it is (no cookie in the reply).
 *
 * Why not just set it every time: if the proxy sets ANY cookie on a server action, Next.js
 * treats it as a changed cookie and redraws the whole page, which cancels a drag on the
 * calendar mid-way. So: no cookie at all while idle logout is off, and on server actions
 * only once the cookie is older than touchMin. Page loads always renew it.
 */
export function idleCookieAction(o: {
  loggedIn: boolean;
  isServerAction: boolean;
  lastActivityMs: number | null;
  nowMs: number;
  timeoutMin: number;
  touchMin: number;
}): "set" | "delete" | "keep" {
  const has = o.lastActivityMs !== null && !Number.isNaN(o.lastActivityMs);
  // Logged out, or idle logout switched off: no cookie needed. Remove a leftover one on a page
  // load (so turning idle logout on later doesn't start from an old time), never on an action.
  if (!o.loggedIn || o.timeoutMin <= 0) return has && !o.isServerAction ? "delete" : "keep";
  if (!o.isServerAction || !has) return "set";
  return o.nowMs - (o.lastActivityMs as number) >= o.touchMin * 60_000 ? "set" : "keep";
}

export function isIdleExpired(lastActivityMs: number | null, nowMs: number, timeoutMin: number): boolean {
  if (timeoutMin <= 0) return false; // 0 = idle logout switched off
  if (lastActivityMs === null || Number.isNaN(lastActivityMs)) return false;
  return nowMs - lastActivityMs > timeoutMin * 60_000;
}
