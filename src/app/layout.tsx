import type { Metadata, Viewport } from "next";
import { connection } from "next/server";
import { PwaSetup } from "@/components/pwa/pwa-setup";
import { appConfig } from "@/config/app.config";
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
export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  userScalable: false,
  viewportFit: "cover",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: pwa.themeColor.light },
    { media: "(prefers-color-scheme: dark)", color: pwa.themeColor.dark },
  ],
};

// English (LTR) for now; a language toggle (Hebrew RTL / English) comes later.
const locale = appConfig.i18n.defaultLocale;
const dir = locale === "he" ? "rtl" : "ltr";

export default async function RootLayout({ children }: LayoutProps<"/">) {
  // Every page is made per request, never at build time: the security policy's nonce
  // (src/proxy.ts) is new on every request, and a page built in advance wouldn't carry it,
  // so its scripts would be blocked.
  await connection();
  return (
    // suppressHydrationWarning: browsers and extensions often add their own attributes to
    // <html>/<body> (e.g. translation, dark-mode helpers). Ignore those two tags only.
    <html lang={locale} dir={dir} className="h-full antialiased" suppressHydrationWarning>
      <body className="min-h-full flex flex-col" suppressHydrationWarning>
        <PwaSetup />
        {children}
      </body>
    </html>
  );
}
