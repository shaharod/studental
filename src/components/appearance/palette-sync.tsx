"use client";
/**
 * Keeps this device's palette in step with the profile (it may have been chosen on another device).
 * Renders nothing. When they differ: recolor the page at once and write the cookie, so the next page
 * (also the login page, after logging out) is drawn in it from the start.
 */
import { useLayoutEffect } from "react";
import { appConfig, type PaletteId } from "@/config/app.config";
import { pageColorOf } from "@/lib/appearance/palettes";

/** Recolors the page on the screen: the colors, and the phone's status bar. */
export function showPalette(palette: PaletteId): void {
  document.documentElement.dataset.palette = palette;
  document.querySelector('meta[name="theme-color"]')?.setAttribute("content", pageColorOf(palette));
}

export function PaletteSync({ saved }: { saved: PaletteId }) {
  useLayoutEffect(() => {
    if (document.documentElement.dataset.palette !== saved) showPalette(saved);
    const { paletteCookie, cookieMaxAgeDays } = appConfig.appearance;
    if (document.cookie.split("; ").includes(`${paletteCookie}=${saved}`)) return;
    const secure = location.protocol === "https:" ? "; secure" : "";
    document.cookie = `${paletteCookie}=${saved}; path=/; max-age=${cookieMaxAgeDays * 24 * 60 * 60}; samesite=lax${secure}`;
  }, [saved]);
  return null;
}
