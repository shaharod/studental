import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { appConfig } from "@/config/app.config";
import { GUIDE_BODIES } from "./body.generated";
import { MANUAL_FILES, MANUAL_PUBLIC_PREFIX, configValue, configValuesIn, extractBody, guideHtml } from "./render";

const read = (lang: "en" | "he") => readFileSync(join(process.cwd(), "docs/manual", MANUAL_FILES[lang]), "utf8");
const manuals = { en: read("en"), he: read("he") };
const { filesPath, pdfFileName } = appConfig.guide;
const SHOTS = `${MANUAL_PUBLIC_PREFIX}${filesPath.slice(1)}/shots/`;
const HE_SHOTS = `${SHOTS}he/`;
const all = (html: string, re: RegExp) => [...html.matchAll(re)].map((m) => m[1]);
const pictures = (html: string) => all(html, /<img [^>]*src="([^"]+)"/g);

describe.each(["en", "he"] as const)("user guide (%s)", (lang) => {
  const manual = manuals[lang];

  it("the in-app text is the current manual (else: npm run manual:build)", () => {
    expect(GUIDE_BODIES[lang]).toBe(extractBody(manual));
  });

  it("every picture is in this language's folder and exists", () => {
    const srcs = pictures(manual);
    expect(srcs.length).toBeGreaterThan(0);
    for (const src of srcs) {
      expect(src.startsWith(lang === "he" ? HE_SHOTS : SHOTS), src).toBe(true);
      expect(existsSync(join(process.cwd(), "docs/manual", src)), src).toBe(true);
    }
  });

  it("the published PDF exists", () => {
    expect(existsSync(join(process.cwd(), "public", filesPath.slice(1), pdfFileName[lang]))).toBe(true);
  });

  it("every contents line and link inside the guide leads somewhere", () => {
    const ids = all(manual, /\sid="([^"]+)"/g);
    for (const to of all(manual, /href="#([^"]+)"/g)) expect(ids).toContain(to);
  });
});

describe("user guide", () => {
  it("both languages have the same chapters, steps, pictures and settings, in the same order", () => {
    const shape = (html: string, shots: string) => ({
      steps: all(html, /data-step="([^"]+)"/g),
      chapters: all(html, /data-chapter="([^"]+)"/g),
      pictures: pictures(html).map((s) => s.replace(shots, "")),
      settings: Object.keys(configValuesIn(html)).sort(),
      questions: all(html, /<(dt)>/g).length,
    });
    expect(shape(manuals.he, HE_SHOTS)).toEqual(shape(manuals.en, SHOTS));
  });

  it("fills in numbers from the settings", () => {
    const values = configValuesIn(manuals.en);
    expect(values["inbox.archiveKeepDays"]).toBe(String(appConfig.inbox.archiveKeepDays));
    const html = guideHtml('<p>Kept <span data-config="inbox.archiveKeepDays">0</span> days.</p>');
    expect(html).toContain(`>${appConfig.inbox.archiveKeepDays}</span>`);
    expect(() => configValue("booking.nope")).toThrow();
  });

  it("points pictures at the app's address and loads them lazily", () => {
    const html = guideHtml(`<img src="${SHOTS}a.png" alt="">`);
    expect(html).toBe(`<img loading="lazy" decoding="async" src="${filesPath}/shots/a.png" alt="">`);
  });
});
