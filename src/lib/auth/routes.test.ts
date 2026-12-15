import { describe, expect, it } from "vitest";
import { appConfig } from "@/config/app.config";
import { BOOKING_PATH_PREFIX, bookingRoute } from "@/lib/app-routes";
import { idleCookieAction, isIdleExpired, isPublicPath, redirectFor, ROUTES, sessionStateFrom } from "./routes";

describe("public booking page", () => {
  it("lets everyone through, in every session state", () => {
    const page = bookingRoute("abc123");
    for (const state of ["anonymous", "needs_enroll", "needs_verify", "complete"] as const) {
      expect(redirectFor(page, state)).toBeNull();
    }
    expect(isPublicPath(BOOKING_PATH_PREFIX)).toBe(false);
  });
});

describe("redirectFor", () => {
  it("sends logged-out visitors to login, except on login/sign-up", () => {
    expect(redirectFor(ROUTES.home, "anonymous")).toBe(ROUTES.login);
    expect(redirectFor(ROUTES.mfaVerify, "anonymous")).toBe(ROUTES.login);
    expect(redirectFor(ROUTES.login, "anonymous")).toBeNull();
    expect(redirectFor(ROUTES.signup, "anonymous")).toBeNull();
  });
  it("forces 2FA setup before anything else", () => {
    expect(redirectFor(ROUTES.home, "needs_enroll")).toBe(ROUTES.mfaEnroll);
    expect(redirectFor(ROUTES.mfaVerify, "needs_enroll")).toBe(ROUTES.mfaEnroll);
    expect(redirectFor(ROUTES.mfaEnroll, "needs_enroll")).toBeNull();
  });
  it("forces the 2FA code before anything else", () => {
    expect(redirectFor(ROUTES.home, "needs_verify")).toBe(ROUTES.mfaVerify);
    expect(redirectFor(ROUTES.mfaEnroll, "needs_verify")).toBe(ROUTES.mfaVerify);
    expect(redirectFor(ROUTES.mfaVerify, "needs_verify")).toBeNull();
  });
  it("sends fully logged-in users away from login and 2FA pages", () => {
    for (const p of [ROUTES.login, ROUTES.signup, ROUTES.mfaEnroll, ROUTES.mfaVerify]) {
      expect(redirectFor(p, "complete")).toBe(ROUTES.home);
    }
    expect(redirectFor(ROUTES.home, "complete")).toBeNull();
  });
});

describe("sessionStateFrom", () => {
  it("with 2FA required, maps assurance levels to states", () => {
    expect(sessionStateFrom(false, null, null, true)).toBe("anonymous");
    expect(sessionStateFrom(true, "aal1", "aal1", true)).toBe("needs_enroll");
    expect(sessionStateFrom(true, "aal1", "aal2", true)).toBe("needs_verify");
    expect(sessionStateFrom(true, "aal2", "aal2", true)).toBe("complete");
  });
  it("with 2FA off, any logged-in session is complete", () => {
    expect(sessionStateFrom(false, null, null, false)).toBe("anonymous");
    expect(sessionStateFrom(true, "aal1", "aal1", false)).toBe("complete");
    expect(sessionStateFrom(true, "aal1", "aal2", false)).toBe("complete");
  });
});

describe("isIdleExpired", () => {
  // Any positive timeout works; use the configured one if it is switched on.
  const timeoutMin = appConfig.auth.idleTimeoutMin > 0 ? appConfig.auth.idleTimeoutMin : 1;
  const timeoutMs = timeoutMin * 60_000;
  const now = Date.now();
  it("is not expired just inside the timeout", () => {
    expect(isIdleExpired(now - timeoutMs + 1, now, timeoutMin)).toBe(false);
  });
  it("is expired just past the timeout", () => {
    expect(isIdleExpired(now - timeoutMs - 1, now, timeoutMin)).toBe(true);
  });
  it("is not expired when there is no activity record yet", () => {
    expect(isIdleExpired(null, now, timeoutMin)).toBe(false);
  });
  it("never expires when the timeout is 0 (switched off)", () => {
    expect(isIdleExpired(0, now, 0)).toBe(false);
  });
});

describe("idleCookieAction", () => {
  const timeoutMin = appConfig.auth.idleTimeoutMin > 0 ? appConfig.auth.idleTimeoutMin : 1;
  const { idleTouchMin: touchMin } = appConfig.auth;
  const now = Date.now();
  const base = { loggedIn: true, isServerAction: false, lastActivityMs: now, nowMs: now, timeoutMin, touchMin };
  it("renews the cookie on every page load", () => {
    expect(idleCookieAction(base)).toBe("set");
  });
  it("leaves a fresh cookie alone on a server action (a cookie there redraws the page)", () => {
    expect(idleCookieAction({ ...base, isServerAction: true, lastActivityMs: now - touchMin * 60_000 + 1 })).toBe("keep");
  });
  it("renews an old cookie on a server action", () => {
    expect(idleCookieAction({ ...base, isServerAction: true, lastActivityMs: now - touchMin * 60_000 })).toBe("set");
    expect(idleCookieAction({ ...base, isServerAction: true, lastActivityMs: null })).toBe("set");
  });
  it("sets no cookie at all while idle logout is off", () => {
    expect(idleCookieAction({ ...base, timeoutMin: 0, lastActivityMs: null })).toBe("keep");
    expect(idleCookieAction({ ...base, timeoutMin: 0, isServerAction: true })).toBe("keep");
  });
  it("removes a leftover cookie on a page load, never on a server action", () => {
    expect(idleCookieAction({ ...base, timeoutMin: 0 })).toBe("delete");
    expect(idleCookieAction({ ...base, loggedIn: false })).toBe("delete");
    expect(idleCookieAction({ ...base, loggedIn: false, isServerAction: true })).toBe("keep");
    expect(idleCookieAction({ ...base, loggedIn: false, lastActivityMs: null })).toBe("keep");
  });
});
