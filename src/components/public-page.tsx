/**
 * The frame of every page without an account (sign-in pages, the patient's booking page): the faint teeth pattern,
 * the language button at the top end, the content in the middle, and small links at the very bottom.
 * `palette`: draw it in this palette (booking: the student's); without it, in this device's own.
 */
import type { ReactNode } from "react";
import { LanguageSwitch } from "@/components/settings/language-switch";
import { TeethPattern } from "@/components/ui/teeth-pattern";
import { appConfig, type PaletteId } from "@/config/app.config";

export function PublicPage({ palette, footer, children }: { palette?: PaletteId; footer?: ReactNode; children: ReactNode }) {
  return (
    <div data-palette={palette} className="sd-palette-page sd-plain-page">
      <TeethPattern />
      <div className="flex justify-end px-4 pt-4 lg:px-7 lg:pt-6">
        <LanguageSwitch locales={appConfig.i18n.locales} />
      </div>
      <main className="mx-auto flex w-full max-w-md flex-1 flex-col px-4 pt-4 pb-6 lg:max-w-none lg:items-center lg:justify-center">{children}</main>
      {footer && <footer className="px-6 pb-5 text-center text-footnote text-ink-2">{footer}</footer>}
    </div>
  );
}
