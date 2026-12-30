/** Color palettes: which one applies, and its page color. The colors: src/app/palettes.css. */
import { appConfig, type PaletteId } from "@/config/app.config";

/** A saved value (cookie, database) as a palette of this app version; anything unknown = the default. */
export function toPalette(value: string | null | undefined): PaletteId {
  const { palettes, defaultPalette } = appConfig.appearance;
  return palettes.find((p) => p.id === value)?.id ?? defaultPalette;
}

/**
 * Which palette a page that just opened should have. Normally the one saved on the profile. But a page copy
 * kept for offline use carries the profile as it was back then: if this device's cookie changed after the
 * page was drawn, the page is such an old copy, and the cookie (the newer choice) wins.
 */
export function paletteToShow(o: { saved: PaletteId; drawnWith: string | null; cookie: string | null }): PaletteId {
  return o.cookie !== null && o.cookie !== o.drawnWith ? toPalette(o.cookie) : o.saved;
}

/** The palette's page color, for the phone's status bar and the installed app's window. */
export function pageColorOf(id: PaletteId): string {
  const { palettes, defaultPalette } = appConfig.appearance;
  return (palettes.find((p) => p.id === id) ?? palettes.find((p) => p.id === defaultPalette) ?? palettes[0]).page;
}
