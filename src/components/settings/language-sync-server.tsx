/** Server part of <LanguageSync>: reads my saved choice and hands it over. Used by the logged-in layouts. */
import { appConfig } from "@/config/app.config";
import { mySavedLanguage } from "@/server/i18n/language";
import { LanguageSync } from "./language-sync";

export async function LanguageSyncFor({ userId }: { userId: string }) {
  const saved = await mySavedLanguage(userId);
  const { localeCookie, addressAsCookie, cookieMaxAgeDays } = appConfig.i18n;
  return <LanguageSync saved={saved} cookieNames={{ locale: localeCookie, addressAs: addressAsCookie }} maxAgeDays={cookieMaxAgeDays} />;
}
