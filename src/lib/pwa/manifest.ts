/**
 * The install file (web app manifest): name, icons, colors, and "open full screen".
 * Phones read it when the app is added to the home screen.
 */
import type { MetadataRoute } from "next";
import type { AppConfig } from "@/config/app.config";
import { APP_ROUTES } from "@/lib/app-routes";
import { pageColorOf } from "@/lib/appearance/palettes";
import { iconList, iconPath } from "./paths";

export function buildManifest(config: AppConfig): MetadataRoute.Manifest {
  const { pwa } = config;
  // One file for everyone: the default palette (each page sets its own status-bar color, app/layout.tsx).
  const page = pageColorOf(config.appearance.defaultPalette);
  return {
    id: APP_ROUTES.home, // never change: it is how phones recognise the installed app
    name: pwa.name,
    short_name: pwa.shortName,
    description: pwa.description,
    start_url: APP_ROUTES.home,
    scope: "/",
    display: "standalone", // own window, no browser bars
    background_color: page,
    theme_color: page,
    lang: config.i18n.defaultLocale,
    dir: config.i18n.defaultLocale === "he" ? "rtl" : "ltr",
    icons: iconList(pwa.iconSizes, pwa.appleIconSize)
      .filter((i) => i.name !== "apple")
      .map((i) => ({
        src: iconPath(i.name),
        sizes: `${i.size}x${i.size}`,
        type: "image/png",
        purpose: i.maskable ? "maskable" : "any",
      })),
  };
}
