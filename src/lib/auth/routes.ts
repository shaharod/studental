/**
 * Which pages need what. Pure functions, so they're easy to test.
 */

export const ROUTES = {
  home: "/",
  login: "/login",
  signup: "/signup",
  mfaEnroll: "/mfa/enroll",
  mfaVerify: "/mfa/verify",
} as const;

/** Pages for people who are NOT logged in. */
const GUEST_ONLY = new Set<string>([ROUTES.login, ROUTES.signup]);

/** Pages for people who logged in with a password but haven't finished 2FA. */
const MFA_PAGES = new Set<string>([ROUTES.mfaEnroll, ROUTES.mfaVerify]);

export type SessionState =
  | "anonymous" // not logged in
  | "needs_enroll" // logged in, no authenticator set up yet
  | "needs_verify" // logged in, authenticator exists, code not entered this session
  | "complete"; // logged in and passed 2FA (aal2)

/** Where to send a visitor, or null to let them through. */
export function redirectFor(path: string, state: SessionState): string | null {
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
export function isIdleExpired(lastActivityMs: number | null, nowMs: number, timeoutMin: number): boolean {
  if (timeoutMin <= 0) return false; // 0 = idle logout switched off
  if (lastActivityMs === null || Number.isNaN(lastActivityMs)) return false;
  return nowMs - lastActivityMs > timeoutMin * 60_000;
}
