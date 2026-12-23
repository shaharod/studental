import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { appConfig } from "@/config/app.config";
import { GUIDE_BODY } from "./body.generated";
import { MANUAL_PUBLIC_PREFIX, configValue, configValuesIn, extractBody, guideHtml } from "./render";

const manual = readFileSync(join(process.cwd(), "docs/manual/manual.html"), "utf8");
const { filesPath, pdfFileName } = appConfig.guide;

describe("user guide", () => {
  it("the in-app text is the current manual.html (else: npm run manual:build)", () => {
    expect(GUIDE_BODY).toBe(extractBody(manual));
  });

  it("every picture is in the app's guide folder and exists", () => {
    const srcs = [...manual.matchAll(/<img [^>]*src="([^"]+)"/g)].map((m) => m[1]);
    expect(srcs.length).toBeGreaterThan(0);
    for (const src of srcs) {
      expect(src.startsWith(`${MANUAL_PUBLIC_PREFIX}${filesPath.slice(1)}/`)).toBe(true);
      expect(existsSync(join(process.cwd(), "docs/manual", src)), src).toBe(true);
    }
  });

  it("the published PDF exists", () => {
    expect(existsSync(join(process.cwd(), "public", filesPath.slice(1), pdfFileName))).toBe(true);
  });

  it("fills in numbers from the settings", () => {
    const values = configValuesIn(manual);
    expect(values["inbox.archiveKeepDays"]).toBe(String(appConfig.inbox.archiveKeepDays));
    const html = guideHtml('<p>Kept <span data-config="inbox.archiveKeepDays">0</span> days.</p>');
    expect(html).toContain(`>${appConfig.inbox.archiveKeepDays}</span>`);
    expect(() => configValue("booking.nope")).toThrow();
  });

  it("points pictures at the app's address and loads them lazily", () => {
    const html = guideHtml(`<img src="${MANUAL_PUBLIC_PREFIX}${filesPath.slice(1)}/shots/a.png" alt="">`);
    expect(html).toBe(`<img loading="lazy" decoding="async" src="${filesPath}/shots/a.png" alt="">`);
  });
});
