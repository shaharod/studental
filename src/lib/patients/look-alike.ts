/**
 * "Already in My Patients?": does a new patient look like one I already have?
 *
 * Used when booking a new patient, so the same person isn't added twice by mistake
 * (a typo in the name, or the name typed differently). Runs only on the device, on the
 * names and phones stored there; nothing is sent anywhere.
 *
 * Two patients look alike when:
 *   - their phones have the same digits (+972 counts as a leading 0), or
 *   - their names are the same, in any order and any case, or
 *   - their names differ by a few typos ("Lexie Gray" / "Lexie Grey"), or
 *   - only part of a name was typed and it fits ("Lexie" / "Lexie Grey").
 * Two different people with the same name also look alike: the user picks (the phone
 * shown next to each one helps).
 */
import type { LocalPatient } from "./backup";
import type { LookAlikeSettings } from "@/lib/calendar/types";

/** Why a patient looks like the new one, strongest first. */
export type LookAlikeReason = "phone" | "name" | "similarName";

export type LookAlike = { patient: LocalPatient; reason: LookAlikeReason };

/** Phone digits only; an Israeli +972 number is written with a leading 0 instead. */
export function phoneDigits(phone: string): string {
  const digits = phone.replace(/\D/g, "");
  return digits.startsWith("972") ? `0${digits.slice(3)}` : digits;
}

/** Words of a name, lower-case, letters only (works for Hebrew too). */
function nameWords(name: string): string[] {
  return name.toLocaleLowerCase().split(/[^\p{L}]+/u).filter(Boolean);
}

/** Fewest one-letter changes (add, remove, replace) that turn `a` into `b`. */
export function typos(a: string, b: string): number {
  let prev = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const row = [i];
    for (let j = 1; j <= b.length; j++) {
      row[j] = Math.min(prev[j] + 1, row[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    }
    prev = row;
  }
  return prev[b.length];
}

/** Typos in `a` vs `b`, or Infinity if more than the longer word allows (so an added letter, as in
 *  Hebrew spellings like כהן / כוהן, still counts as a typo). */
function wordTypos(a: string, b: string, s: LookAlikeSettings): number {
  const t = typos(a, b);
  return t <= Math.floor(Math.max(a.length, b.length) / s.lettersPerTypo) ? t : Infinity;
}

/** Every order of a short list (names have few words). */
function orders<T>(list: T[]): T[][] {
  if (list.length <= 1) return [list];
  return list.flatMap((x, i) => orders([...list.slice(0, i), ...list.slice(i + 1)]).map((rest) => [x, ...rest]));
}

/** Names with more words than this are compared in their written order only. */
const MAX_REORDERED_WORDS = 4;

/** How the typed name compares with a saved one: "name", "similarName" or null. */
function compareNames(typed: string[], saved: string[], s: LookAlikeSettings): "name" | "similarName" | null {
  if (typed.length === 0 || saved.length === 0) return null;
  if (typed.length === saved.length) {
    const tries = typed.length <= MAX_REORDERED_WORDS ? orders(typed) : [typed];
    let best = Infinity;
    for (const order of tries) {
      const total = order.reduce((sum, w, i) => sum + wordTypos(w, saved[i], s), 0);
      best = Math.min(best, total);
    }
    if (best === 0) return "name";
    return best <= s.maxTypos ? "similarName" : null;
  }
  // Part of a name: every long-enough word of the shorter name fits a word of the longer one.
  const [short, long] = typed.length < saved.length ? [typed, saved] : [saved, typed];
  const checked = short.filter((w) => w.length >= s.minNameLetters);
  if (checked.length === 0) return null;
  let total = 0;
  for (const w of checked) {
    total += Math.min(...long.map((l) => wordTypos(w, l, s)));
  }
  return total <= s.maxTypos ? "similarName" : null;
}

const STRENGTH: Record<LookAlikeReason, number> = { phone: 0, name: 1, similarName: 2 };

/**
 * My saved patients that look like the one being typed (name and/or phone), strongest
 * first, at most `s.maxShown`. Empty when nothing was typed or nothing fits.
 */
export function findLookAlikes(
  typed: { name: string; phone: string },
  saved: LocalPatient[],
  s: LookAlikeSettings,
): LookAlike[] {
  const phone = phoneDigits(typed.phone);
  const words = nameWords(typed.name);
  const found: LookAlike[] = [];
  for (const patient of saved) {
    const samePhone = phone.length >= s.minPhoneDigits && phoneDigits(patient.phone) === phone;
    const reason = samePhone ? "phone" : compareNames(words, nameWords(patient.name), s);
    if (reason) found.push({ patient, reason });
  }
  return found.sort((a, b) => STRENGTH[a.reason] - STRENGTH[b.reason]).slice(0, s.maxShown);
}

/**
 * My saved patients with exactly the same phone digits (+972 counts as a leading 0), other than
 * `self`. Used when editing a patient's phone: only identical numbers, not similar ones (user, 2026-12-13).
 */
export function findSamePhone(phone: string, saved: LocalPatient[], self: string, s: LookAlikeSettings): LocalPatient[] {
  const digits = phoneDigits(phone);
  if (digits.length < s.minPhoneDigits) return [];
  return saved.filter((p) => p.patientId !== self && phoneDigits(p.phone) === digits).slice(0, s.maxShown);
}
