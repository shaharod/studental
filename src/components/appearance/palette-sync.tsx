"use client";
/**
 * Keeps this device's palette in step with the profile (it may have been chosen on another device).
 * Renders nothing. When they differ: recolor the page at once and write the cookie, so the next page
 * (also the login page, after logging out) is drawn in it from the start.
 * A copy of the page saved for offline use never brings an old palette back (paletteToShow).
 */
import { useLayoutEffect } from "react";
import { appConfig, type PaletteId } from "@/config/app.config";
import { pageColorOf, paletteToShow } from "@/lib/appearance/palettes";

/** Recolors the page on the screen: the colors, and the phone's status bar. */
export function showPalette(palette: PaletteId): void {
  document.documentElement.dataset.palette = palette;
  document.querySelector('meta[name="theme-color"]')?.setAttribute("content", pageColorOf(palette));
}

/** `drawnWith`: this device's palette cookie when the server drew the page. */
export function PaletteSync({ saved, drawnWith }: { saved: PaletteId; drawnWith: string | null }) {
  useLayoutEffect(() => {
    const { paletteCookie, cookieMaxAgeDays } = appConfig.appearance;
    const cookie = document.cookie.split("; ").find((c) => c.startsWith(`${paletteCookie}=`))?.slice(paletteCookie.length + 1) ?? null;
    const palette = paletteToShow({ saved, drawnWith, cookie });
    if (document.documentElement.dataset.palette !== palette) showPalette(palette);
    if (cookie === palette) return;
    const secure = location.protocol === "https:" ? "; secure" : "";
    document.cookie = `${paletteCookie}=${palette}; path=/; max-age=${cookieMaxAgeDays * 24 * 60 * 60}; samesite=lax${secure}`;
  }, [saved, drawnWith]);
  return null;
}
