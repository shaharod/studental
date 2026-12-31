import { describe, expect, it } from "vitest";
import { getMessages } from "@/lib/i18n/messages";
import { existingAccountEmail } from "./existing-account";

const urls = { loginUrl: "https://example.test/login", forgotUrl: "https://example.test/forgot-password" };

describe("existingAccountEmail", () => {
  it("has both links and the catalog subject (English)", () => {
    const w = getMessages("en", null).email;
    const m = existingAccountEmail(urls, w);
    expect(m.subject).toBe(w.existingSubject);
    for (const body of [m.text, m.html]) {
      expect(body).toContain(urls.loginUrl);
      expect(body).toContain(urls.forgotUrl);
    }
    expect(m.html).not.toContain('dir="rtl"');
  });

  it("is right-to-left in Hebrew", () => {
    const w = getMessages("he", null).email;
    const m = existingAccountEmail(urls, w);
    expect(m.subject).toBe(w.existingSubject);
    expect(m.html).toContain('dir="rtl"');
  });
});
