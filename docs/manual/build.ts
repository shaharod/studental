/**
 * Builds BOTH forms of the user guide, in both languages (never one without the others), from
 * docs/manual/manual.html (English) and manual.he.html (Hebrew):
 *  1. the in-app guide page's text: src/lib/guide/body.generated.ts (the page is src/app/(settings)/guide);
 *  2. the PDFs, with page numbers: public/manual/<pdfFileName> (the download icon on that page, published
 *     with the app) and a local copy for reading here, docs/manual/<pdfFileName> (not in git).
 * Numbers from the app's settings (<span data-config="…">) are filled in for both.
 * Run: npm run manual:build
 */
import { copyFileSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { chromium } from "@playwright/test";
import { appConfig } from "../../src/config/app.config.ts";
import { MANUAL_FILES, configValuesIn, extractBody } from "../../src/lib/guide/render.ts";

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, "..", "..");
const { filesPath, pdfFileName } = appConfig.guide;
const LANGS = ["en", "he"] as const;
const FOOTER = { en: "Studental User Guide", he: "המדריך למשתמש של Studental" };
const htmlFile = (lang: (typeof LANGS)[number]) => join(here, MANUAL_FILES[lang]);
const html = { en: readFileSync(htmlFile("en"), "utf8"), he: readFileSync(htmlFile("he"), "utf8") };

// 1. The in-app page's text.
const generated = join(root, "src", "lib", "guide", "body.generated.ts");
writeFileSync(
  generated,
  "// Made by `npm run manual:build` from docs/manual/manual.html and manual.he.html. Don't edit: edit those and rebuild.\n" +
    `export const GUIDE_BODIES = {\n${LANGS.map((l) => `  ${l}: ${JSON.stringify(extractBody(html[l]))},\n`).join("")}};\n`,
);
console.log(`Saved ${generated}`);

// 2. The PDFs.
const browser = await chromium.launch();
for (const lang of LANGS) {
  const published = join(root, "public", filesPath.slice(1), pdfFileName[lang]);
  const local = join(here, pdfFileName[lang]);
  const page = await browser.newPage();
  await page.goto(pathToFileURL(htmlFile(lang)).href, { waitUntil: "load" });
  await page.evaluate((v) => {
    document.querySelectorAll<HTMLElement>("[data-config]").forEach((el) => (el.textContent = v[el.dataset.config!]));
  }, configValuesIn(html[lang]));
  await page.pdf({
    path: published,
    format: "A4",
    printBackground: true,
    preferCSSPageSize: true,
    displayHeaderFooter: true,
    headerTemplate: "<span></span>",
    footerTemplate:
      `<div dir="${lang === "he" ? "rtl" : "ltr"}" style="width:100%;font-size:8px;color:#a1a1aa;padding:0 15mm;display:flex;justify-content:space-between;font-family:'Times New Roman',Times,serif">` +
      `<span>${FOOTER[lang]}</span><span class="pageNumber"></span></div>`,
  });
  await page.close();
  copyFileSync(published, local);
  console.log(`Saved ${published}\nSaved ${local}`);
}
await browser.close();
