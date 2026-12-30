"use client";
/**
 * The language button on pages without an account (login, sign-up, the patient's booking page), at the top end:
 * a globe and "En" / "עב", with a small menu. Saves the choice in this device's cookie only; the page
 * redraws in it. Each language is written in itself, so anyone can find theirs.
 */
import { useTransition } from "react";
import { Icon } from "@/components/ui/icons";
import { MenuButton } from "@/components/ui/menu";
import { useLocale, useT } from "@/lib/i18n/client";
import type { Locale } from "@/lib/i18n/types";
import { setLanguageCookie } from "@/server/i18n/actions";

/** Short names on the button, each in its own language. */
const SHORT: Record<Locale, string> = { en: "En", he: "עב" };

export function LanguageSwitch({ locales }: { locales: Locale[] }) {
  const t = useT();
  const current = useLocale();
  const [pending, start] = useTransition();
  return (
    <MenuButton label={t.settings.language.title} icon="globe" text={SHORT[current]} width="w-47.5" disabled={pending}>
      {(close) =>
        locales.map((l) => (
          <button
            key={l}
            type="button"
            role="menuitemradio"
            aria-checked={l === current}
            onClick={() => {
              close();
              if (l !== current) start(async () => void (await setLanguageCookie(l)));
            }}
            className="flex h-11.5 w-full items-center gap-2.5 border-separator px-3.5 text-start text-base text-ink active:bg-fill hover:bg-fill/60 [&+&]:border-t-[0.5px]"
          >
            <span className="flex w-4.5 shrink-0 text-link">{l === current && <Icon name="check" size={18} weight={2.2} />}</span>
            <span lang={l} dir={l === "he" ? "rtl" : "ltr"}>{l === "he" ? t.settings.language.hebrew : t.settings.language.english}</span>
          </button>
        ))
      }
    </MenuButton>
  );
}
