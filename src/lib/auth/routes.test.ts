import { describe, expect, it } from "vitest";
import { appConfig } from "@/config/app.config";
import { BOOKING_PATH_PREFIX, bookingRoute } from "@/lib/app-routes";
import { DEV_PREVIEW_PATH, idleCookieAction, isIdleExpired, isPublicPath, redirectFor, ROUTES, sessionStateFrom } from "./routes";

describe("public booking page", () => {
  it("lets everyone through, in every session state", () => {
    const page = bookingRoute("abc123");
    for (const state of ["anonymous", "needs_code", "complete"] as const) {
      expect(redirectFor(page, state)).toBeNull();
    }
    expect(isPublicPath(BOOKING_PATH_PREFIX)).toBe(false);
  });
});

describe("design preview page", () => {
  it("needs a login everywhere but the development server", () => {
    // Tests run with NODE_ENV=test; production builds with "production": both must ask for a login.
    expect(process.env.NODE_ENV).not.toBe("development");
    expect(isPublicPath(DEV_PREVIEW_PATH)).toBe(false);
    expect(redirectFor(DEV_PREVIEW_PATH, "anonymous")).toBe(ROUTES.login);
  });
});

describe("redirectFor", () => {
  it("sends logged-out visitors to login, except on login/sign-up", () => {
    expect(redirectFor(ROUTES.home, "anonymous")).toBe(ROUTES.login);
    expect(redirectFor(ROUTES.loginCode, "anonymous")).toBe(ROUTES.login);
    expect(redirectFor(ROUTES.login, "anonymous")).toBeNull();
    expect(redirectFor(ROUTES.signup, "anonymous")).toBeNull();
  });
  it("keeps a half login (password, no code yet) on the code page", () => {
    for (const p of [ROUTES.home, ROUTES.login, ROUTES.signup, "/calendar"]) {
      expect(redirectFor(p, "needs_code")).toBe(ROUTES.loginCode);
    }
    expect(redirectFor(ROUTES.loginCode, "needs_code")).toBeNull();
    expect(redirectFor(ROUTES.privacy, "needs_code")).toBeNull();
  });
  it("sends fully logged-in users away from login and code pages", () => {
    for (const p of [ROUTES.login, ROUTES.signup, ROUTES.loginCode]) {
      expect(redirectFor(p, "complete")).toBe(ROUTES.home);
    }
    expect(redirectFor(ROUTES.home, "complete")).toBeNull();
  });
});

describe("sessionStateFrom", () => {
  it("needs the sd_ok claim to count as fully logged in", () => {
    expect(sessionStateFrom(false, false)).toBe("anonymous");
    expect(sessionStateFrom(false, true)).toBe("anonymous");
    expect(sessionStateFrom(true, false)).toBe("needs_code");
    expect(sessionStateFrom(true, true)).toBe("complete");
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
