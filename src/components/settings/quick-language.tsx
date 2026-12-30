"use client";
/**
 * The quick language switch (user, 2026-12-29): "English" / "עברית", a tick on the active one.
 * Inside the Account menu (on computers behind its Language row). Saved on the profile (every device follows) and in this device's cookies;
 * the page then redraws in the new language. Each name is written in its own language, so anyone
 * can find theirs. Account Settings → Language stays too (it also has Address Me As).
 */
import { useState, useTransition } from "react";
import { CheckIcon } from "@/components/ui/icons";
import { useLocale, useT } from "@/lib/i18n/client";
import type { Locale } from "@/lib/i18n/types";
import { setMyLanguage } from "@/server/i18n/actions";

/** The two options, as menu items. `itemClass`: the look of the menu they sit in. */
export function LanguageOptions({ locales, itemClass, onChosen }: { locales: Locale[]; itemClass: string; onChosen?: () => void }) {
  const t = useT();
  const current = useLocale();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const name = (l: Locale) => (l === "he" ? t.settings.language.hebrew : t.settings.language.english);
  return (
    <div role="group" aria-label={t.settings.language.title}>
      {locales.map((l) => (
        <button
          key={l}
          type="button"
          role="menuitemradio"
          aria-checked={l === current}
          disabled={pending}
          onClick={() => {
            if (l === current) return onChosen?.();
            setError(null);
            start(async () => {
              const r = await setMyLanguage(l, null);
              if (!r.ok) setError(r.error);
              else onChosen?.();
            });
          }}
          className={`${itemClass} flex items-center justify-between gap-6`}
        >
          <span lang={l} dir={l === "he" ? "rtl" : "ltr"}>
            {name(l)}
          </span>
          <span aria-hidden className={`text-link ${l === current ? "" : "invisible"}`}>
            <CheckIcon />
          </span>
        </button>
      ))}
      {error && (
        <p role="alert" className="px-4 py-1 text-footnote whitespace-normal text-danger">
          {error}
        </p>
      )}
    </div>
  );
}
