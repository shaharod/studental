"use server";
/**
 * Change how the app looks for me, on every device.
 * - setMyPalette: Color Theme. Saved on the profile, and in this device's cookie (the page redraws in it).
 * - setMyUiPref: one display choice (config uiPrefs), e.g. Home's checklist or rings. No cookie, so the page
 *   is not redrawn: the caller shows the new choice itself.
 */
import { cookies } from "next/headers";
import { appConfig } from "@/config/app.config";
import { toPalette } from "@/lib/appearance/palettes";
import type { UiPrefs } from "@/lib/appearance/ui-prefs";
import type { ActionResult } from "@/lib/calendar/types";
import { getT } from "@/lib/i18n/server";
import { requireUser } from "@/server/auth/session";
import { createSupabaseServerClient } from "@/server/supabase/server-client";

export async function setMyPalette(palette: string): Promise<ActionResult> {
  await requireUser();
  const failed = async (): Promise<ActionResult> => ({ ok: false, error: (await getT()).settings.colorTheme.saveFailed });
  if (typeof palette !== "string" || toPalette(palette) !== palette) return failed();
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.rpc("set_my_palette", { p_palette: palette });
  if (error) return failed();
  const { paletteCookie, cookieMaxAgeDays } = appConfig.appearance;
  (await cookies()).set(paletteCookie, palette, {
    path: "/",
    maxAge: cookieMaxAgeDays * 24 * 60 * 60,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
  });
  return { ok: true, data: null };
}

export async function setMyUiPref<K extends keyof UiPrefs>(key: K, value: UiPrefs[K]): Promise<ActionResult> {
  await requireUser();
  const supabase = await createSupabaseServerClient();
  // The database checks the key and the value (only the ones in config uiPrefs).
  const { error } = await supabase.rpc("set_my_ui_pref", { p_key: key, p_value: value });
  return error ? { ok: false, error: (await getT()).settings.colorTheme.saveFailed } : { ok: true, data: null };
}
