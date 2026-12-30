/** Server part of <PaletteSync>: reads my saved palette and hands it over. Used by the logged-in layouts. */
import { getPaletteCookie } from "@/lib/appearance/server";
import { mySavedAppearance } from "@/server/appearance/saved";
import { PaletteSync } from "./palette-sync";

export async function PaletteSyncFor({ userId }: { userId: string }) {
  const { palette } = await mySavedAppearance(userId);
  return palette && <PaletteSync saved={palette} drawnWith={await getPaletteCookie()} />;
}
