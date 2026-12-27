import { describe, expect, it } from "vitest";
import { appConfig } from "@/config/app.config";
import { newDeviceEmail } from "./new-device";
import { NEVER_ASKS } from "./wording";

describe("newDeviceEmail", () => {
  const base = {
    firstName: "Meredith",
    when: new Date("2026-12-27T10:00:00Z"),
    device: "Safari on iPhone",
    timeZone: appConfig.calendar.timeZone,
    formatLocale: appConfig.i18n.formatLocale.en,
    devicesUrl: "https://example.test/account/devices",
    forgotUrl: "https://example.test/forgot-password",
  };

  it("says which device, where to remove it, and that we never ask for passwords", () => {
    const m = newDeviceEmail(base);
    expect(m.subject).toMatch(/New device added/);
    for (const part of [m.text, m.html]) {
      expect(part).toContain("Meredith");
      expect(part).toContain("Safari on iPhone");
      expect(part).toContain(base.devicesUrl);
      expect(part).toContain(base.forgotUrl);
    }
    expect(m.text).toContain(NEVER_ASKS);
    expect(m.html).toContain(NEVER_ASKS.replaceAll("'", "&#39;"));
  });

  it("escapes the device name in the html", () => {
    const m = newDeviceEmail({ ...base, device: "<b>Phone</b>" });
    expect(m.html).not.toContain("<b>Phone</b>");
    expect(m.html).toContain("&lt;b&gt;Phone&lt;/b&gt;");
  });

  it("works without a first name", () => {
    expect(newDeviceEmail({ ...base, firstName: "" }).text.startsWith("Hi,")).toBe(true);
  });
});
