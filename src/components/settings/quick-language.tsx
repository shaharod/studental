"use client";
/**
 * The quick language switch (user, 2026-12-29): "English" / "עברית", a tick on the active one.
 * Phone: inside the Account menu. Computer: a row in the sidebar, right above my name, that opens
 * the same two options. Saved on the profile (every device follows) and in this device's cookies;
 * the page then redraws in the new language. Each name is written in its own language, so anyone
 * can find theirs. Account Settings → Language stays too (it also has Address Me As).
 */
import { useEffect, useRef, useState, useTransition } from "react";
import { GlobeIcon } from "@/components/settings/settings-icons";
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
          <span aria-hidden className={`text-accent ${l === current ? "" : "invisible"}`}>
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

const ITEM = "block w-full px-4 py-2.5 text-start text-body text-ink hover:bg-fill/60";

/** Computer: the sidebar row (globe + the current language); opens the two options above it. */
export function SidebarLanguage({ locales, className }: { locales: Locale[]; className: string }) {
  const t = useT();
  const current = useLocale();
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);

  // Close on a tap outside, or on Escape.
  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => box.current && !box.current.contains(e.target as Node) && setOpen(false);
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("pointerdown", onDown);
    window.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onDown);
      window.removeEventListener("keydown", onKey);
    };
  }, [open]);

  return (
    <div ref={box} className="relative">
      <button
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
        className={`${className} w-full`}
      >
        <GlobeIcon />
        <span className="flex-1 text-start">{t.settings.language.row}</span>
        <span className="text-footnote text-ink-2" lang={current}>
          {current === "he" ? t.settings.language.hebrew : t.settings.language.english}
        </span>
      </button>
      {open && (
        <div
          role="menu"
          aria-label={t.settings.language.title}
          style={{ whiteSpace: "nowrap" }}
          className="absolute start-0 bottom-full z-40 mb-2 min-w-full overflow-hidden rounded-card border-[0.5px] border-separator bg-surface py-1 shadow-lg"
        >
          <LanguageOptions locales={locales} itemClass={ITEM} onChosen={() => setOpen(false)} />
        </div>
      )}
    </div>
  );
}
