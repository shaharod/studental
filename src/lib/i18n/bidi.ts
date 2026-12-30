/**
 * Keeps a left-to-right piece (a patient code, a word in Latin letters, a time range) in order inside a
 * Hebrew sentence: wraps it in invisible "isolate" marks (LRI … PDI). Harmless in English text.
 * In JSX prefer <bdi> or dir="ltr"; use this for plain strings (titles, toasts, emails, push).
 */
export function ltr(text: string): string {
  return `\u2066${text}\u2069`;
}

/**
 * A Hebrew one-letter prefix (ל, ב, מ, ו, ש, ה, כ) joined to a word: with a hyphen before digits or
 * Latin letters ("ל-Studental", "ב-12:00"), straight onto a Hebrew word ("לכריסטינה").
 */
export function hePrefix(prefix: string, word: string): string {
  return /^[\p{Script=Hebrew}]/u.test(word.trim()) ? `${prefix}${word}` : `${prefix}-${word}`;
}

/** A patient code inside a Hebrew sentence: kept in order (ltr) and never split at its hyphen ("P-" / "5WGK"). */
export function ltrCode(code: string): string {
  return ltr(code.replace(/-/g, "‑"));
}

/** A piece of a line, by the direction of its letters: "rtl" (Hebrew), "ltr" (Latin), or "none" (spaces, "·", digits…). */
export type Run = { text: string; dir: "rtl" | "ltr" | "none" };

/**
 * Splits a line into runs of one direction each ("זמן פנוי של Alexandrina · מרגריטה" → Hebrew, " ",
 * "Alexandrina", " · ", "מרגריטה"). Spaces and signs between letters of the same direction stay in that run
 * ("Robbins-Karev", "עם מרגריטה"); between two directions they are a run of their own.
 * Used to cut each name at ITS end with "…" (calendar labels), whatever the screen's direction.
 */
export function directionRuns(text: string): Run[] {
  const kind = (ch: string): Run["dir"] =>
    /\p{Script=Hebrew}/u.test(ch) ? "rtl" : /\p{L}/u.test(ch) ? "ltr" : "none";
  const runs: Run[] = [];
  let pending = ""; // signs waiting to see which direction comes next
  for (const ch of text) {
    const k = kind(ch);
    const last = runs[runs.length - 1];
    if (k === "none") {
      pending += ch;
    } else if (last && last.dir === k) {
      last.text += pending + ch;
      pending = "";
    } else {
      if (pending) runs.push({ text: pending, dir: "none" });
      pending = "";
      runs.push({ text: ch, dir: k });
    }
  }
  if (pending) runs.push({ text: pending, dir: "none" });
  return runs;
}
