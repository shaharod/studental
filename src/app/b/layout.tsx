import type { Metadata } from "next";
import { BookingPrivacyLine } from "@/components/booking-public/privacy-line";
import { LanguageSwitch } from "@/components/settings/language-switch";
import { appConfig } from "@/config/app.config";
import { ROUTES } from "@/lib/auth/routes";

// The patient's booking page is not our app for them: no install file (manifest), no home-screen
// icon or "open full screen" tags. (Replaces the root layout's values for /b/… only.)
export const metadata: Metadata = {
  manifest: null,
  icons: null,
  appleWebApp: null,
};

// The patient's booking page (/b/<code>): opened by strangers without a login, so it has its own
// plain frame, outside the logged-in app (no tabs, no account menu). Phone first.
export default function PublicBookingLayout({ children }: LayoutProps<"/b">) {
  return (
    <main className="sd-page-grey mx-auto flex w-full max-w-md flex-1 flex-col gap-5 px-4 py-8">
      {children}
      <BookingPrivacyLine privacyHref={ROUTES.privacy} />
      {/* The patient's own language (browser), with a visible switch (user, 2026-12-29). */}
      <LanguageSwitch locales={appConfig.i18n.locales} />
    </main>
  );
}
