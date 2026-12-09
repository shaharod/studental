import { describe, expect, it } from "vitest";
import { appConfig } from "@/config/app.config";
import { isIdleExpired, redirectFor, ROUTES, sessionStateFrom } from "./routes";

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
  it("maps assurance levels to states", () => {
    expect(sessionStateFrom(false, null, null)).toBe("anonymous");
    expect(sessionStateFrom(true, "aal1", "aal1")).toBe("needs_enroll");
    expect(sessionStateFrom(true, "aal1", "aal2")).toBe("needs_verify");
    expect(sessionStateFrom(true, "aal2", "aal2")).toBe("complete");
  });
});

describe("isIdleExpired", () => {
  const timeoutMs = appConfig.auth.idleTimeoutMin * 60_000;
  const now = Date.now();
  it("is not expired just inside the timeout", () => {
    expect(isIdleExpired(now - timeoutMs + 1, now, appConfig.auth.idleTimeoutMin)).toBe(false);
  });
  it("is expired just past the timeout", () => {
    expect(isIdleExpired(now - timeoutMs - 1, now, appConfig.auth.idleTimeoutMin)).toBe(true);
  });
  it("is not expired when there is no activity record yet", () => {
    expect(isIdleExpired(null, now, appConfig.auth.idleTimeoutMin)).toBe(false);
  });
});
