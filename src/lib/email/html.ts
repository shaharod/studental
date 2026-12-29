/**
 * Small helpers for our own emails' html: escaping, a value in bold inside a translated sentence,
 * and the text direction (Hebrew emails are right-to-left).
 */
import { formatLongDateTime } from "@/lib/i18n/format";
import { getMessages, type Messages } from "@/lib/i18n/messages";

/** The email words (catalog area `email`), in the recipient's language. */
export type EmailTexts = Messages["email"];

/** English, for callers that don't pass texts yet. */
export const englishEmail = (): EmailTexts => getMessages("en", null).email;

export function escapeHtml(s: string): string {
  return s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c] as string);
}

const SLOT = "\u0000";

/**
 * A translated sentence as html, with its values in bold: `sentence` gets placeholders, the
 * sentence is escaped, then each placeholder becomes <strong>value</strong> (escaped too).
 */
export function boldIn(sentence: (...slots: string[]) => string, values: string[], plain: string[] = []): string {
  const slots = values.map((_, i) => `${SLOT}${i}${SLOT}`);
  let html = escapeHtml(sentence(...slots, ...plain));
  values.forEach((v, i) => (html = html.replace(slots[i], `<strong>${escapeHtml(v)}</strong>`)));
  return html;
}

/** The whole html body in the language's direction. */
export function wrapDir(html: string, w: EmailTexts): string {
  return w.dir === "rtl" ? `<div dir="rtl" style="text-align:right">\n${html}\n</div>` : html;
}

/** "Tuesday, 29 December 2026 at 20:00" in the email's language and the app's time zone. */
export function fullWhen(when: Date, formatLocale: string, timeZone: string): string {
  return formatLongDateTime(when, { formatLocale, timeZone });
}
