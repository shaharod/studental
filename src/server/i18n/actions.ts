"use server";
/**
 * Change the language / "address me as".
 * - setMyLanguage: logged in: saved on the profile (every device follows) and in the auth user's
 *   metadata (Supabase's own emails pick their language from it), then in this device's cookies.
 * - setLanguageCookie: login / sign-up pages (no account yet): this device's cookie, plus a "picked"
 *   mark: it is the newest choice, so after the login <LanguageSync> saves it to the account (instead of
 *   replacing it with the account's language). The sign-up form sends the language along too.
 */
import { cookies } from "next/headers";
import { appConfig } from "@/config/app.config";
import type { ActionResult } from "@/lib/calendar/types";
import { isAddressAs, isLocale } from "@/lib/i18n/negotiate";
import type { Locale } from "@/lib/i18n/types";
import { getT } from "@/lib/i18n/server";
import { requireUser } from "@/server/auth/session";
import { createSupabaseServerClient } from "@/server/supabase/server-client";

async function writeCookies(locale: Locale | null, addressAs: "m" | "f" | "" | null, picked = false) {
  const { localeCookie, addressAsCookie, pickedCookie, cookieMaxAgeDays } = appConfig.i18n;
  const jar = await cookies();
  const opts = { path: "/", maxAge: cookieMaxAgeDays * 24 * 60 * 60, sameSite: "lax" as const, secure: process.env.NODE_ENV === "production" };
  if (locale) jar.set(localeCookie, locale, opts);
  if (picked) jar.set(pickedCookie, "1", opts);
  else jar.delete(pickedCookie); // saved on the account now (or never picked here)
  if (addressAs === "") jar.delete(addressAsCookie);
  else if (addressAs) jar.set(addressAsCookie, addressAs, opts);
}

/** locale null = keep; addressAs null = keep, "" = back to not chosen (neutral). */
export async function setMyLanguage(locale: string | null, addressAs: string | null): Promise<ActionResult> {
  const t = await getT();
  if (locale !== null && !isLocale(locale, appConfig.i18n.locales)) return { ok: false, error: t.settings.language.saveFailed };
  if (addressAs !== null && addressAs !== "" && !isAddressAs(addressAs)) return { ok: false, error: t.settings.language.saveFailed };
  await requireUser();
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.rpc("set_my_language", { p_locale: locale, p_address_as: addressAs });
  if (error) return { ok: false, error: t.settings.language.saveFailed };
  if (locale) await supabase.auth.updateUser({ data: { locale } }); // best effort: only Supabase's emails read it
  await writeCookies(locale, addressAs as "m" | "f" | "" | null);
  return { ok: true, data: null };
}

export async function setLanguageCookie(locale: string): Promise<ActionResult> {
  if (!isLocale(locale, appConfig.i18n.locales)) return { ok: false, error: (await getT()).settings.language.saveFailed };
  await writeCookies(locale, null, true);
  return { ok: true, data: null };
}
