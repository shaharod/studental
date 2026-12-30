/**
 * The frame of the patient's booking page: opened by strangers without a login, so it is outside the
 * logged-in app (no tabs, no account menu). Phone first. Drawn in the student's color palette.
 */
import type { ReactNode } from "react";
import { BookingPrivacyLine } from "@/components/booking-public/privacy-line";
import { LanguageSwitch } from "@/components/settings/language-switch";
import { appConfig, type PaletteId } from "@/config/app.config";
import { ROUTES } from "@/lib/auth/routes";

export function BookingFrame({ palette, children }: { palette: PaletteId; children: ReactNode }) {
  return (
    <div data-palette={palette} className="sd-palette-page">
      <main className="mx-auto flex w-full max-w-md flex-1 flex-col gap-5 px-4 py-8">
        {children}
        <BookingPrivacyLine privacyHref={ROUTES.privacy} />
        {/* The patient's own language (browser), with a visible switch (user, 2026-12-29). */}
        <LanguageSwitch locales={appConfig.i18n.locales} />
      </main>
    </div>
  );
}
