import type { Metadata, Viewport } from "next";
import { connection } from "next/server";
import type { CSSProperties } from "react";
import { PwaSetup } from "@/components/pwa/pwa-setup";
import { appConfig } from "@/config/app.config";
import { pageColorOf } from "@/lib/appearance/palettes";
import { getPalette } from "@/lib/appearance/server";
import { I18nProvider } from "@/lib/i18n/client";
import { dirOf } from "@/lib/i18n/negotiate";
import { i18nForBrowser } from "@/lib/i18n/server";
import { iconPath } from "@/lib/pwa/paths";
import "./globals.css";

const { pwa } = appConfig;

export const metadata: Metadata = {
  title: pwa.name,
  description: pwa.description,
  // iPhone home-screen icon. (The install file, /manifest.webmanifest, is linked automatically.)
  icons: { apple: { url: iconPath("apple"), sizes: `${pwa.appleIconSize}x${pwa.appleIconSize}` } },
  // iPhone: open full screen (no Safari bars) when started from the home screen.
  appleWebApp: { capable: true, title: pwa.shortName, statusBarStyle: "default" },
  // Stop phone browsers from turning numbers, emails and dates into links on their own.
  // (They change the page before the app starts, which breaks React's "hydration" check.)
  formatDetection: { telephone: false, email: false, address: false, date: false },
};

// Phones: the page is exactly the screen width, can't be pinched or zoomed (it's an app,
// and iPhones would otherwise zoom in when a text box is tapped), and may use the whole
// screen (viewport-fit=cover); globals.css keeps content clear of the notch and home bar.
// The status bar takes the palette's page color.
export async function generateViewport(): Promise<Viewport> {
  return {
    width: "device-width",
    initialScale: 1,
    maximumScale: 1,
    userScalable: false,
    viewportFit: "cover",
    themeColor: pageColorOf(await getPalette()),
  };
}

export default async function RootLayout({ children }: LayoutProps<"/">) {
  // Every page is made per request, never at build time: the security policy's nonce
  // (src/proxy.ts) is new on every request, and a page built in advance wouldn't carry it,
  // so its scripts would be blocked.
  await connection();
  // Language (HE stage): saved choice (cookie) → the browser's language → default. Hebrew = right to left.
  const i18n = await i18nForBrowser();
  // Colors: this device's palette (cookie, kept in step with the profile).
  const palette = await getPalette();
  const motion = { "--sd-fade-ms": `${appConfig.nav.tabFadeMs}ms`, "--sd-open-ms": `${appConfig.nav.openMs}ms` } as CSSProperties;
  return (
    // suppressHydrationWarning: browsers and extensions often add their own attributes to
    // <html>/<body> (e.g. translation, dark-mode helpers). Ignore those two tags only.
    <html lang={i18n.locale} dir={dirOf(i18n.locale)} data-palette={palette} style={motion} className="h-full antialiased" suppressHydrationWarning>
      <body className="min-h-full flex flex-col" suppressHydrationWarning>
        <I18nProvider {...i18n}>
          <PwaSetup />
          {children}
        </I18nProvider>
      </body>
    </html>
  );
}
