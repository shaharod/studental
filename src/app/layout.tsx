import type { Metadata } from "next";
import { appConfig } from "@/config/app.config";
import "./globals.css";

export const metadata: Metadata = {
  title: "Studental",
  description: "Scheduling and requirement tracking for dental students",
  // Stop phone browsers from turning numbers, emails and dates into links on their own.
  // (They change the page before the app starts, which breaks React's "hydration" check.)
  formatDetection: { telephone: false, email: false, address: false, date: false },
};

// Temporary: the language/direction toggle (Hebrew RTL / English) comes in a later M1 step.
const locale = appConfig.i18n.defaultLocale;
const dir = locale === "he" ? "rtl" : "ltr";

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    // suppressHydrationWarning: browsers and extensions often add their own attributes to
    // <html>/<body> (e.g. translation, dark-mode helpers). Ignore those two tags only.
    <html lang={locale} dir={dir} className="h-full antialiased" suppressHydrationWarning>
      <body className="min-h-full flex flex-col" suppressHydrationWarning>{children}</body>
    </html>
  );
}
