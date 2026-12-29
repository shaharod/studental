"use client";
/**
 * Keeps this device's language cookies in step with the profile (the choice may have been changed on
 * another device: every device shows the same). Renders nothing. When they differ: write the cookies
 * and redraw the page in the saved language. Only while online (a redraw offline would reload the page).
 * Exception (user, 2026-12-29): a language picked on the login / sign-up page (`picked`) is the newest
 * choice: it is saved to the account instead (the page already shows it).
 */
import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { useAddressAs, useLocale } from "@/lib/i18n/client";
import type { AddressAs, Locale } from "@/lib/i18n/types";
import { setMyLanguage } from "@/server/i18n/actions";

export function LanguageSync({
  saved,
  picked,
  cookieNames,
  maxAgeDays,
}: {
  saved: { locale: Locale | null; addressAs: AddressAs };
  picked: boolean;
  cookieNames: { locale: string; addressAs: string };
  maxAgeDays: number;
}) {
  const router = useRouter();
  const locale = useLocale();
  const addressAs = useAddressAs();
  useEffect(() => {
    if (picked) {
      // Saves it on the profile (every device follows) and clears the "picked" mark.
      if (navigator.onLine) void setMyLanguage(locale, null);
      return;
    }
    const localeOff = saved.locale !== null && saved.locale !== locale;
    const addressOff = saved.addressAs !== addressAs;
    if ((!localeOff && !addressOff) || !navigator.onLine) return;
    const tail = `; path=/; max-age=${maxAgeDays * 24 * 60 * 60}; samesite=lax${location.protocol === "https:" ? "; secure" : ""}`;
    if (localeOff) document.cookie = `${cookieNames.locale}=${saved.locale}${tail}`;
    document.cookie = saved.addressAs
      ? `${cookieNames.addressAs}=${saved.addressAs}${tail}`
      : `${cookieNames.addressAs}=; path=/; max-age=0`;
    router.refresh();
  }, [picked, saved.locale, saved.addressAs, locale, addressAs, cookieNames.locale, cookieNames.addressAs, maxAgeDays, router]);
  return null;
}
