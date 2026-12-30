/** My palette and display choices as saved on the profile, read once per page load. */
import "server-only";
import { cache } from "react";
import type { PaletteId } from "@/config/app.config";
import { toPalette } from "@/lib/appearance/palettes";
import { toUiPrefs, type UiPrefs } from "@/lib/appearance/ui-prefs";
import { createSupabaseServerClient } from "@/server/supabase/server-client";

export type SavedAppearance = {
  /** null = couldn't be read just now (keep what this device shows). Never chosen = the default palette. */
  palette: PaletteId | null;
  uiPrefs: UiPrefs;
};

export const mySavedAppearance = cache(async (userId: string): Promise<SavedAppearance> => {
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase.from("profiles").select("palette, ui_prefs").eq("user_id", userId).maybeSingle();
  return { palette: data ? toPalette(data.palette as string | null) : null, uiPrefs: toUiPrefs(data?.ui_prefs) };
});
