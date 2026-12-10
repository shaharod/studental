/**
 * The appointment title is the procedure ("Composite filling") and is shared with my partner,
 * so it must never contain a patient's name. The names live only on this device; this checks
 * the title against them before it is sent.
 */

/** Words of a text, lower-case, letters only (works for Hebrew too). */
function words(text: string): string[] {
  return text.toLocaleLowerCase().split(/[^\p{L}]+/u).filter(Boolean);
}

/**
 * The first word of one of `names` that appears as a whole word in `title`, or null.
 * Name words shorter than `minLetters` are ignored (too likely to be ordinary words).
 */
export function patientNameIn(title: string, names: Iterable<string>, minLetters: number): string | null {
  const inTitle = new Set(words(title));
  for (const name of names) {
    for (const w of words(name)) {
      if (w.length >= minLetters && inTitle.has(w)) return w;
    }
  }
  return null;
}
