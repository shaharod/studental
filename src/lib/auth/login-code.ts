/**
 * Pure helpers for the emailed login code (Revision 4 step 2). Server and tests.
 */

/** "callie@studental.test" → "ca•••@studental.test" (the code page shows where the code went). */
export function maskEmail(email: string): string {
  const at = email.lastIndexOf("@");
  if (at <= 0) return "•••";
  const name = email.slice(0, at);
  const shown = name.length <= 2 ? name.slice(0, 1) : name.slice(0, 2);
  return `${shown}•••${email.slice(at)}`;
}

/** What the person typed → the code's digits, or null if it can't be a code (spaces and dashes forgiven). */
export function parseLoginCode(input: unknown, length: number): string | null {
  if (typeof input !== "string") return null;
  const digits = input.replace(/[\s-]/g, "");
  return new RegExp(`^\\d{${length}}$`).test(digits) ? digits : null;
}

/** A random code of `length` digits, evenly spread (no modulo bias). `random` fills a Uint32Array. */
export function makeLoginCode(length: number, random: (a: Uint32Array) => Uint32Array): string {
  const limit = Math.floor(0x1_0000_0000 / 10) * 10;
  let out = "";
  const buf = new Uint32Array(1);
  while (out.length < length) {
    const n = random(buf)[0];
    if (n < limit) out += String(n % 10);
  }
  return out;
}
