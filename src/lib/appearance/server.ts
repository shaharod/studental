/** The palette on the server (root layout): this device's cookie, which follows the profile after login. */
import "server-only";
import { cookies } from "next/headers";
import { cache } from "react";
import { appConfig, type PaletteId } from "@/config/app.config";
import { toPalette } from "./palettes";

/** The cookie as it came with this request (null: this device has none yet). */
export async function getPaletteCookie(): Promise<string | null> {
  return (await cookies()).get(appConfig.appearance.paletteCookie)?.value ?? null;
}

export const getPalette = cache(async (): Promise<PaletteId> => toPalette(await getPaletteCookie()));
