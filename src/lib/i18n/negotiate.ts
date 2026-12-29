/**
 * Which language to show: the saved choice if there is one, else the phone/browser language
 * (user, 2026-12-29), else the default. A plain module (server and browser).
 */
import type { AddressAs, Locale } from "./types";

export function isLocale(value: unknown, locales: readonly Locale[]): value is Locale {
  return typeof value === "string" && (locales as readonly string[]).includes(value);
}

export function isAddressAs(value: unknown): value is "m" | "f" {
  return value === "m" || value === "f";
}

export function toAddressAs(value: unknown): AddressAs {
  return isAddressAs(value) ? value : null;
}

/**
 * The first of our languages in an Accept-Language header ("he-IL,he;q=0.9,en-US;q=0.8"),
 * by quality, or null. "iw" is the old code for Hebrew (some Android phones still send it).
 */
export function fromAcceptLanguage(header: string | null | undefined, locales: readonly Locale[]): Locale | null {
  if (!header) return null;
  const wanted = header
    .split(",")
    .map((part, i) => {
      const [tag, ...params] = part.trim().split(";");
      const q = params.map((p) => p.trim()).find((p) => p.startsWith("q="));
      const quality = q ? Number(q.slice(2)) : 1;
      return { lang: tag.trim().toLowerCase().split("-")[0], quality: Number.isFinite(quality) ? quality : 0, i };
    })
    .filter((w) => w.lang && w.quality > 0)
    .sort((a, b) => b.quality - a.quality || a.i - b.i);
  for (const w of wanted) {
    const lang = w.lang === "iw" ? "he" : w.lang;
    if (isLocale(lang, locales)) return lang;
  }
  return null;
}

/** Saved choice → browser language → default. */
export function pickLocale(
  saved: string | null | undefined,
  acceptLanguage: string | null | undefined,
  locales: readonly Locale[],
  fallback: Locale,
): Locale {
  if (isLocale(saved, locales)) return saved;
  return fromAcceptLanguage(acceptLanguage, locales) ?? fallback;
}

export function dirOf(locale: Locale): "rtl" | "ltr" {
  return locale === "he" ? "rtl" : "ltr";
}
