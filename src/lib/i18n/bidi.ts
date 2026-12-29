/**
 * Keeps a left-to-right piece (a patient code, a word in Latin letters, a time range) in order inside a
 * Hebrew sentence: wraps it in invisible "isolate" marks (LRI … PDI). Harmless in English text.
 * In JSX prefer <bdi> or dir="ltr"; use this for plain strings (titles, toasts, emails, push).
 */
export function ltr(text: string): string {
  return `\u2066${text}\u2069`;
}
