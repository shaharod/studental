/**
 * "Filling" → "Fillings", "Surgery" → "Surgeries" (never "Surgerys"), for procedure names the user typed.
 * English only and simple on purpose: a name that doesn't end in a Latin letter, or already ends in "s", stays as it is.
 */
export function englishPlural(n: number, name: string): string {
  if (n === 1 || !/[a-z]$/i.test(name) || /s$/i.test(name)) return name;
  if (/[^aeiou]y$/i.test(name)) return `${name.slice(0, -1)}ies`;
  return /(x|z|ch|sh)$/i.test(name) ? `${name}es` : `${name}s`;
}
