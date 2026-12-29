import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { getMessages } from "@/lib/i18n/messages";

/** The Supabase emails (supabase/templates): English and Hebrew, chosen by the user metadata "locale". */
const names = ["confirmation", "recovery", "email_change", "password_changed_notification"];
const html = (n: string) => readFileSync(`supabase/templates/${n}.html`, "utf8");
const esc = (s: string) => s.replaceAll("'", "&#39;");

describe("Supabase email templates in two languages", () => {
  it.each(names)("%s: a safe language check, Hebrew right-to-left, the anti-scam line in both", (n) => {
    const t = html(n);
    // printf: a missing locale (older accounts) can't make the template fail.
    expect(t).toContain('{{ if eq (printf "%v" .Data.locale) "he" }}<div dir="rtl"');
    expect(t).toContain("{{ else }}");
    expect(t.trimEnd().endsWith("{{ end }}")).toBe(true);
    expect(t).toContain(esc(getMessages("he", null).email.neverAsk));
    expect(t).toContain(esc(getMessages("en", null).email.neverAsk));
  });
  it("every link appears in both languages", () => {
    for (const n of names) {
      for (const link of html(n).match(/href="[^"]+"/g) ?? []) expect(html(n).split(link).length - 1).toBe(2);
    }
  });
  it("the subjects carry both languages, Hebrew first", () => {
    const config = readFileSync("supabase/config.jsonc", "utf8");
    const subjects = [...config.matchAll(/"subject": "([^"]+)"/g)].map((m) => m[1]);
    expect(subjects.length).toBe(4);
    for (const s of subjects) expect(s).toMatch(/^[\u0590-\u05FF].* \/ [A-Z]/);
  });
});
