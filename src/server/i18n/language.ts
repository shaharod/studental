/**
 * My saved language + "address me as" (profile), read once per page load.
 * The layouts of logged-in screens pass it to <LanguageSync>, which copies it into the cookies when
 * this device's cookies differ (the choice was changed on another device).
 */
import "server-only";
import { cache } from "react";
import { appConfig } from "@/config/app.config";
import { isLocale, toAddressAs } from "@/lib/i18n/negotiate";
import type { AddressAs, Locale } from "@/lib/i18n/types";
import { createSupabaseServerClient } from "@/server/supabase/server-client";

export type SavedLanguage = { locale: Locale | null; addressAs: AddressAs };

export const mySavedLanguage = cache(async (userId: string): Promise<SavedLanguage> => {
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase.from("profiles").select("locale, address_as").eq("user_id", userId).maybeSingle();
  const locale = isLocale(data?.locale, appConfig.i18n.locales) ? data.locale : null;
  return { locale, addressAs: toAddressAs(data?.address_as) };
});
