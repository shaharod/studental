import { describe, expect, it } from "vitest";
import { appConfig } from "@/config/app.config";
import { describeDevice, newLoginEmail } from "./new-login";
import { NEVER_ASKS } from "./wording";
import { getMessages } from "@/lib/i18n/messages";

describe("describeDevice", () => {
  it.each([
    ["Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1", "Safari on iPhone"],
    ["Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/131.0 Mobile/15E148 Safari/604.1", "Chrome on iPhone"],
    ["Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36", "Chrome on Mac"],
    ["Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36 Edg/131.0", "Edge on Windows"],
    ["Mozilla/5.0 (Linux; Android 14) Gecko/20100101 Firefox/133.0", "Firefox on Android"],
    ["", "an unknown browser"],
  ])("%s", (ua, expected) => {
    expect(describeDevice(ua)).toBe(expected);
  });
});

describe("newLoginEmail", () => {
  const base = {
    firstName: "Meredith",
    when: new Date("2026-12-22T10:00:00Z"),
    device: "Safari on iPhone",
    timeZone: appConfig.calendar.timeZone,
    formatLocale: appConfig.i18n.formatLocale.en,
    forgotUrl: "https://example.test/forgot-password",
    accountUrl: "https://example.test/account",
  };
  it("says what, when, where to act, and that we never ask for passwords", () => {
    const m = newLoginEmail(base);
    expect(m.subject).toMatch(/New login/);
    for (const part of [m.text, m.html]) {
      expect(part).toContain("Meredith");
      expect(part).toContain("Safari on iPhone");
      expect(part).toContain(base.forgotUrl);
      expect(part).toContain(base.accountUrl);
    }
    expect(m.text).toContain(NEVER_ASKS);
    expect(m.html).toContain(NEVER_ASKS.replaceAll("'", "&#39;"));
  });
  it("escapes what it puts into the HTML", () => {
    const m = newLoginEmail({ ...base, firstName: "<b>x</b>", device: "<script>" });
    expect(m.html).not.toContain("<script>");
    expect(m.html).not.toContain("<b>x</b>");
  });
});

describe("emails in Hebrew", () => {
  const he = getMessages("he", null).email;
  it("is right-to-left, Hebrew words, the device in bold", () => {
    const m = newLoginEmail(
      {
        firstName: "Meredith",
        when: new Date("2026-12-22T10:00:00Z"),
        device: describeDevice("", he),
        timeZone: appConfig.calendar.timeZone,
        formatLocale: appConfig.i18n.formatLocale.he,
        forgotUrl: "https://example.test/forgot-password",
        accountUrl: "https://example.test/account",
      },
      he,
    );
    expect(m.subject).toBe(he.newLoginSubject);
    expect(m.html.startsWith('<div dir="rtl"')).toBe(true);
    expect(m.html).toContain(`<strong>${he.deviceUnknown}</strong>`);
    expect(m.text).toContain(he.neverAsk);
    expect(m.text).toContain("שלום Meredith,");
  });
});
