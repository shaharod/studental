/**
 * The user guide's text, ready for the in-app guide page (src/app/(settings)/guide).
 *
 * The text is written once per language, in docs/manual/manual.html and manual.he.html (the PDFs are made from the same files).
 * `npm run manual:build` copies their bodies into body.generated.ts; this file turns it into what the page shows:
 *  - pictures point at the app's own copy (public/manual/shots → /manual/shots) and load only when scrolled to;
 *  - numbers from the app's settings (<span data-config="booking.pastKeepDays">30</span>) are filled in,
 *    so the guide never says a number the app no longer uses.
 */
import { appConfig } from "../../config/app.config.ts";

/** The guide's text file per language, in docs/manual/. Same steps, same pictures (a test checks it). */
export const MANUAL_FILES = { en: "manual.html", he: "manual.he.html" } as const;

/** How manual.html points at the pictures (from docs/manual/ to public/). */
export const MANUAL_PUBLIC_PREFIX = "../../public/";

/** The part of manual.html the page shows: everything inside <body>, without notes for writers (<!-- -->). */
export function extractBody(html: string): string {
  const start = html.indexOf("<body>");
  const end = html.lastIndexOf("</body>");
  if (start < 0 || end < start) throw new Error("manual.html has no <body>");
  return html
    .slice(start + "<body>".length, end)
    .replace(/<!--[\s\S]*?-->/g, "")
    .trim();
}

/** A value from the app's settings by its dotted name ("booking.pastKeepDays"), as text. */
export function configValue(path: string): string {
  let v: unknown = appConfig;
  for (const part of path.split(".")) {
    if (v === null || typeof v !== "object" || !(part in v)) throw new Error(`guide: no setting "${path}"`);
    v = (v as Record<string, unknown>)[part];
  }
  if (typeof v !== "number" && typeof v !== "string") throw new Error(`guide: setting "${path}" is not a number or text`);
  return String(v);
}

/** Every setting the guide names, with its value now (also used for the PDF). */
export function configValuesIn(html: string): Record<string, string> {
  const out: Record<string, string> = {};
  for (const m of html.matchAll(/data-config="([\w.]+)"/g)) out[m[1]] = configValue(m[1]);
  return out;
}

/** The guide body as the in-app page shows it. */
export function guideHtml(body: string): string {
  return body
    .replaceAll(`src="${MANUAL_PUBLIC_PREFIX}`, 'src="/')
    .replace(/<img /g, '<img loading="lazy" decoding="async" ')
    .replace(/(<span data-config="([\w.]+)">)[^<]*(<\/span>)/g, (_m, open: string, path: string, close: string) => `${open}${configValue(path)}${close}`);
}
