/**
 * Anti-scam (M5 L1): no web addresses in text that partners or patients see (procedure names,
 * the booking link's note and address). A scammer could otherwise send a patient a "pay here"
 * link that looks like it comes from the student.
 *
 * The database runs the same check (migration 27, private.has_web_address); this one gives the
 * message before anything is sent. Endings come from config (text.linkTlds).
 */
import { appConfig } from "@/config/app.config";
import { getMessages } from "@/lib/i18n/messages";

/** The message shown when a text has a web address in it: `t.errors.noLinks` (this English copy is for old callers). */
export const NO_LINKS_MESSAGE = getMessages("en", null).errors.noLinks;

/** Regexes for one list of endings (exported for tests). */
export function linkPatterns(tlds: readonly string[]): RegExp[] {
  const ending = tlds.join("|");
  return [
    // http://… https://… www.…
    /(?:https?:\/\/|www\.)/i,
    // name.com, sub.name.co.il (letters, digits, hyphens before the dot), not followed by a letter
    new RegExp(`[\\p{L}\\p{N}-]\\.(?:${ending})(?![\\p{L}\\p{N}])`, "iu"),
    // any word.word/… (a path after an unknown ending)
    /[\p{L}\p{N}-]\.\p{L}{2,}\/\S/iu,
    // an IP address 192.168.0.1
    /\b\d{1,3}(?:\.\d{1,3}){3}\b/,
  ];
}

const PATTERNS = linkPatterns(appConfig.text.linkTlds);

/** True if the text contains something that looks like a web address. */
export function hasWebAddress(text: string, patterns: RegExp[] = PATTERNS): boolean {
  return patterns.some((re) => re.test(text));
}
