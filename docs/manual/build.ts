/**
 * Builds BOTH forms of the user guide from docs/manual/manual.html (never one without the other):
 *  1. the in-app guide page's text: src/lib/guide/body.generated.ts (the page is src/app/(settings)/guide);
 *  2. the PDF, with page numbers: public/manual/<pdfFileName> (the download icon on that page, published
 *     with the app) and a local copy for reading here, docs/manual/<pdfFileName> (not in git).
 * Numbers from the app's settings (<span data-config="…">) are filled in for both.
 * Run: npm run manual:build
 */
import { copyFileSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { chromium } from "@playwright/test";
import { appConfig } from "../../src/config/app.config.ts";
import { configValuesIn, extractBody } from "../../src/lib/guide/render.ts";

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, "..", "..");
const htmlFile = join(here, "manual.html");
const html = readFileSync(htmlFile, "utf8");
const { filesPath, pdfFileName } = appConfig.guide;

// 1. The in-app page's text.
const generated = join(root, "src", "lib", "guide", "body.generated.ts");
writeFileSync(
  generated,
  "// Made by `npm run manual:build` from docs/manual/manual.html. Don't edit: edit manual.html and rebuild.\n" +
    `export const GUIDE_BODY = ${JSON.stringify(extractBody(html))};\n`,
);
console.log(`Saved ${generated}`);

// 2. The PDF.
const published = join(root, "public", filesPath.slice(1), pdfFileName);
const local = join(here, pdfFileName);
const values = configValuesIn(html);
const browser = await chromium.launch();
const page = await browser.newPage();
await page.goto(pathToFileURL(htmlFile).href, { waitUntil: "load" });
await page.evaluate((v) => {
  document.querySelectorAll<HTMLElement>("[data-config]").forEach((el) => (el.textContent = v[el.dataset.config!]));
}, values);
await page.pdf({
  path: published,
  format: "A4",
  printBackground: true,
  preferCSSPageSize: true,
  displayHeaderFooter: true,
  headerTemplate: "<span></span>",
  footerTemplate:
    '<div style="width:100%;font-size:8px;color:#a1a1aa;padding:0 15mm;display:flex;justify-content:space-between;font-family:\'Times New Roman\',Times,serif">' +
    '<span>Studental User Guide</span><span class="pageNumber"></span></div>',
});
await browser.close();
copyFileSync(published, local);
console.log(`Saved ${published}\nSaved ${local}`);
