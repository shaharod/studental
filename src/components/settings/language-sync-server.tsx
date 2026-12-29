/** Server part of <LanguageSync>: reads my saved choice and hands it over. Used by the logged-in layouts. */
import { cookies } from "next/headers";
import { appConfig } from "@/config/app.config";
import { mySavedLanguage } from "@/server/i18n/language";
import { LanguageSync } from "./language-sync";

export async function LanguageSyncFor({ userId }: { userId: string }) {
  const { localeCookie, addressAsCookie, pickedCookie, cookieMaxAgeDays } = appConfig.i18n;
  const [saved, jar] = await Promise.all([mySavedLanguage(userId), cookies()]);
  const picked = jar.has(pickedCookie);
  return (
    <LanguageSync saved={saved} picked={picked} cookieNames={{ locale: localeCookie, addressAs: addressAsCookie }} maxAgeDays={cookieMaxAgeDays} />
  );
}
