/** The palette on the server (root layout): this device's cookie, which follows the profile after login. */
import "server-only";
import { cookies } from "next/headers";
import { cache } from "react";
import { appConfig, type PaletteId } from "@/config/app.config";
import { toPalette } from "./palettes";

export const getPalette = cache(async (): Promise<PaletteId> => {
  return toPalette((await cookies()).get(appConfig.appearance.paletteCookie)?.value);
});
