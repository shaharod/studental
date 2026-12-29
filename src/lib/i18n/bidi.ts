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
