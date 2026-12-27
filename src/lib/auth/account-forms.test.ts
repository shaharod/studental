import { existsSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { appConfig } from "@/config/app.config";
import {
  CONSENT_FIELD,
  PASSWORDS_DIFFER,
  afterEmailLink,
  cameFromRecentEmailLink,
  consentGiven,
  emailLinkType,
  forgotPasswordSchema,
  resetPasswordSchema,
} from "./account-forms";
import { NEVER_ASK } from "@/lib/security/never-ask";
import { isPublicPath, redirectFor, ROUTES } from "./routes";

const good = "Aa1" + "x".repeat(appConfig.auth.passwordMinLength);

describe("Forgot / Reset Password forms", () => {
  it("needs a real email, lower-cased", () => {
    expect(forgotPasswordSchema.safeParse({ email: "nope" }).success).toBe(false);
    expect(forgotPasswordSchema.parse({ email: " Meredith@Test.Local " }).email).toBe("meredith@test.local");
  });
  it("needs the same strong password twice", () => {
    expect(resetPasswordSchema.safeParse({ password: good, confirm: good }).success).toBe(true);
    const differ = resetPasswordSchema.safeParse({ password: good, confirm: good + "y" });
    expect(differ.success).toBe(false);
    expect(differ.error?.issues[0]?.message).toBe(PASSWORDS_DIFFER);
    expect(resetPasswordSchema.safeParse({ password: "short", confirm: "short" }).success).toBe(false);
  });
});

describe("consent box", () => {
  it("counts only a ticked box", () => {
    const form = new FormData();
    expect(consentGiven(form.get(CONSENT_FIELD))).toBe(false);
    form.set(CONSENT_FIELD, "on");
    expect(consentGiven(form.get(CONSENT_FIELD))).toBe(true);
  });
});

describe("email links", () => {
  it("knows only Supabase's link types", () => {
    expect(emailLinkType("recovery")).toBe("recovery");
    expect(emailLinkType("drop table")).toBeNull();
    expect(emailLinkType(null)).toBeNull();
  });
  it("goes only to our own pages", () => {
    expect(afterEmailLink("recovery", null)).toBe(ROUTES.resetPassword);
    expect(afterEmailLink(null, ROUTES.resetPassword)).toBe(ROUTES.resetPassword);
    expect(afterEmailLink("email", "https://evil.example")).toBe(ROUTES.homeAfterLogin);
    expect(afterEmailLink(null, "//evil.example")).toBe(ROUTES.homeAfterLogin);
    expect(afterEmailLink("email_change", null)).toMatch(/^\/account/);
  });
  it("the landing page exists where the config says", () => {
    expect(existsSync(`src/app${appConfig.email.confirmPath}/route.ts`)).toBe(true);
  });
  it("every email template links to the landing page and says we never ask for passwords", () => {
    const said = NEVER_ASK.replaceAll("'", "&#39;");
    for (const name of ["confirmation", "recovery", "email_change"]) {
      const html = readFileSync(`supabase/templates/${name}.html`, "utf8");
      expect(html).toContain(`{{ .SiteURL }}${appConfig.email.confirmPath}?token_hash={{ .TokenHash }}`);
      expect(html).toContain(said);
    }
    expect(readFileSync("supabase/templates/password_changed_notification.html", "utf8")).toContain(said);
  });
});

describe("routes (L2/L3)", () => {
  it("Privacy, Terms and the email landing page are open to everyone", () => {
    for (const p of [ROUTES.privacy, ROUTES.terms, ROUTES.authConfirm]) {
      expect(isPublicPath(p)).toBe(true);
      expect(redirectFor(p, "anonymous")).toBeNull();
      expect(redirectFor(p, "complete")).toBeNull();
    }
  });
  it("Forgot Password is for logged-out people; Reset Password needs the link's login", () => {
    expect(redirectFor(ROUTES.forgotPassword, "anonymous")).toBeNull();
    expect(redirectFor(ROUTES.forgotPassword, "complete")).toBe(ROUTES.home);
    expect(redirectFor(ROUTES.checkEmail, "anonymous")).toBeNull();
    expect(redirectFor(ROUTES.resetPassword, "anonymous")).toBe(ROUTES.login);
    expect(redirectFor(ROUTES.resetPassword, "complete")).toBeNull();
  });
});

describe("cameFromRecentEmailLink (L6 M3)", () => {
  const now = 1_800_000_000;
  const win = appConfig.auth.resetWindowMin;
  it("yes right after a reset (or other email) link", () => {
    expect(cameFromRecentEmailLink([{ method: "recovery", timestamp: now - 30 }], now, win)).toBe(true);
    expect(cameFromRecentEmailLink([{ method: "otp", timestamp: now - 30 }], now, win)).toBe(true);
  });
  it("no once the window has passed", () => {
    expect(cameFromRecentEmailLink([{ method: "recovery", timestamp: now - win * 60 - 1 }], now, win)).toBe(false);
  });
  it("no for a password login or anything odd", () => {
    expect(cameFromRecentEmailLink([{ method: "password", timestamp: now }], now, win)).toBe(false);
    expect(cameFromRecentEmailLink(undefined, now, win)).toBe(false);
    expect(cameFromRecentEmailLink([{ method: "recovery" }], now, win)).toBe(false);
    expect(cameFromRecentEmailLink([{ method: "recovery", timestamp: now + 3600 }], now, win)).toBe(false);
  });
});
