import type { Metadata } from "next";
import { appConfig } from "@/config/app.config";
import "./globals.css";

export const metadata: Metadata = {
  title: "Studental",
  description: "Scheduling and requirement tracking for dental students",
};

// Temporary: the language/direction toggle (Hebrew RTL / English) comes in a later M1 step.
const locale = appConfig.i18n.defaultLocale;
const dir = locale === "he" ? "rtl" : "ltr";

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang={locale} dir={dir} className="h-full antialiased">
      <body className="min-h-full flex flex-col">{children}</body>
    </html>
  );
}
