/** Color palettes: which one applies, and its page color. The colors: src/app/palettes.css. */
import { appConfig, type PaletteId } from "@/config/app.config";

/** A saved value (cookie, database) as a palette of this app version; anything unknown = the default. */
export function toPalette(value: string | null | undefined): PaletteId {
  const { palettes, defaultPalette } = appConfig.appearance;
  return palettes.find((p) => p.id === value)?.id ?? defaultPalette;
}

/** The palette's page color, for the phone's status bar and the installed app's window. */
export function pageColorOf(id: PaletteId): string {
  const { palettes, defaultPalette } = appConfig.appearance;
  return (palettes.find((p) => p.id === id) ?? palettes.find((p) => p.id === defaultPalette) ?? palettes[0]).page;
}
