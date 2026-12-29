"use client";
/**
 * The small language switch on pages without an account (login, sign-up, the patient's booking page):
 * "English · עברית". Saves the choice in this device's cookie only; the page redraws in it.
 * Each language is written in itself, so anyone can find theirs.
 */
import { useTransition } from "react";
import { useLocale, useT } from "@/lib/i18n/client";
import type { Locale } from "@/lib/i18n/types";
import { setLanguageCookie } from "@/server/i18n/actions";

export function LanguageSwitch({ locales }: { locales: Locale[] }) {
  const t = useT();
  const current = useLocale();
  const [pending, start] = useTransition();
  const label = (l: Locale) => (l === "he" ? t.settings.language.hebrew : t.settings.language.english);
  return (
    <nav aria-label={t.settings.language.title} className="flex items-center justify-center gap-2 text-footnote">
      {locales.map((l, i) => (
        <span key={l} className="flex items-center gap-2">
          {i > 0 && <span aria-hidden className="text-ink-3">·</span>}
          <button
            type="button"
            lang={l}
            dir={l === "he" ? "rtl" : "ltr"}
            aria-current={l === current ? "true" : undefined}
            disabled={pending || l === current}
            onClick={() => start(async () => void (await setLanguageCookie(l)))}
            className={l === current ? "font-semibold text-ink" : "text-accent"}
          >
            {label(l)}
          </button>
        </span>
      ))}
    </nav>
  );
}
