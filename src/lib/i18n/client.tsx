"use client";
/**
 * The language in the browser. The root layout wraps every page in <I18nProvider>; components use
 *   const t = useT();        t.common.save
 *   const locale = useLocale();   const fmt = useFormatLocale();
 */
import { createContext, useContext, useMemo, type ReactNode } from "react";
import { getMessages, type Messages } from "./messages";
import type { AddressAs, Locale } from "./types";

type I18n = { locale: Locale; addressAs: AddressAs; formatLocale: string; t: Messages };

const I18nContext = createContext<I18n | null>(null);

export function I18nProvider({
  locale,
  addressAs,
  formatLocale,
  namesOn,
  children,
}: {
  locale: Locale;
  addressAs: AddressAs;
  formatLocale: string;
  /** config patients.namesOn, from the server. */
  namesOn: boolean;
  children: ReactNode;
}) {
  const value = useMemo(
    () => ({ locale, addressAs, formatLocale, t: getMessages(locale, addressAs, namesOn) }),
    [locale, addressAs, formatLocale, namesOn],
  );
  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

function useI18n(): I18n {
  const value = useContext(I18nContext);
  if (!value) throw new Error("I18nProvider is missing (root layout)");
  return value;
}

export function useT(): Messages {
  return useI18n().t;
}
export function useLocale(): Locale {
  return useI18n().locale;
}
export function useAddressAs(): AddressAs {
  return useI18n().addressAs;
}
/** Intl / Luxon locale for dates and times ("he", "en-gb"). */
export function useFormatLocale(): string {
  return useI18n().formatLocale;
}
