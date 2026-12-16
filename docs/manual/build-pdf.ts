/**
 * Turns the user guide (docs/manual/manual.html + shots/) into docs/manual/Studental-User-Guide.pdf,
 * with page numbers at the bottom. Run: npm run manual:pdf
 */
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { chromium } from "@playwright/test";

const here = dirname(fileURLToPath(import.meta.url));
const out = join(here, "Studental-User-Guide.pdf");

const browser = await chromium.launch();
const page = await browser.newPage();
await page.goto(pathToFileURL(join(here, "manual.html")).href, { waitUntil: "load" });
await page.pdf({
  path: out,
  format: "A4",
  printBackground: true,
  preferCSSPageSize: true,
  displayHeaderFooter: true,
  headerTemplate: "<span></span>",
  footerTemplate:
    '<div style="width:100%;font-size:8px;color:#a1a1aa;padding:0 15mm;display:flex;justify-content:space-between;font-family:Helvetica,Arial,sans-serif">' +
    '<span>Studental User Guide</span><span class="pageNumber"></span></div>',
});
await browser.close();
console.log(`Saved ${out}`);
