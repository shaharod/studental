/**
 * The language on the server (pages, layouts, server actions, generateMetadata).
 * Order: the `sd-lang` cookie (the saved choice; after login a copy of the profile's) → the
 * browser's language → appConfig.i18n.defaultLocale. "Address me as" comes from its cookie the same way.
 * Server actions return texts already in the caller's language: `const t = await getT();`.
 */
import "server-only";
import { cookies, headers } from "next/headers";
import { cache } from "react";
import { appConfig } from "@/config/app.config";
import { getMessages, type Messages } from "./messages";
import { pickLocale, toAddressAs } from "./negotiate";
import type { AddressAs, Locale } from "./types";

export const getLocale = cache(async (): Promise<Locale> => {
  const { locales, defaultLocale, localeCookie } = appConfig.i18n;
  const [jar, head] = await Promise.all([cookies(), headers()]);
  return pickLocale(jar.get(localeCookie)?.value, head.get("accept-language"), locales, defaultLocale);
});

export const getAddressAs = cache(async (): Promise<AddressAs> => {
  return toAddressAs((await cookies()).get(appConfig.i18n.addressAsCookie)?.value);
});

export async function getT(): Promise<Messages> {
  const [locale, addressAs] = await Promise.all([getLocale(), getAddressAs()]);
  return getMessages(locale, addressAs);
}

/** For texts to someone else (emails, push, partner notices): their profile's language. */
export function messagesFor(locale: string | null | undefined, addressAs: string | null | undefined): Messages {
  const { locales, defaultLocale } = appConfig.i18n;
  return getMessages(pickLocale(locale, null, locales, defaultLocale), toAddressAs(addressAs));
}

/** How dates/times are written in this language (Intl / Luxon locale, e.g. "he", "en-gb"). */
export function formatLocaleOf(locale: Locale): string {
  return appConfig.i18n.formatLocale[locale];
}

/** What the browser side needs (root layout → I18nProvider). */
export async function i18nForBrowser() {
  const [locale, addressAs] = await Promise.all([getLocale(), getAddressAs()]);
  return { locale, addressAs, formatLocale: formatLocaleOf(locale), namesOn: appConfig.patients.namesOn };
}
