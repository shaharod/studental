"use client";
/**
 * Account Settings → Color Theme: every palette with a few of its colors; the chosen one has a ✓.
 * Tapping one recolors the app right away and saves it on the profile, so every device follows.
 */
import { useState, useTransition, type CSSProperties } from "react";
import { showPalette } from "@/components/appearance/palette-sync";
import { Card } from "@/components/ui/card";
import { Icon } from "@/components/ui/icons";
import type { PaletteId } from "@/config/app.config";
import { useT } from "@/lib/i18n/client";
import { setMyPalette } from "@/server/appearance/actions";
import { SettingsError, SettingsText } from "./settings-parts";

export function ColorThemeScreen({ palettes, current }: { palettes: PaletteId[]; current: PaletteId }) {
  const T = useT().settings.colorTheme;
  const [chosen, setChosen] = useState(current);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  const choose = (palette: PaletteId) => {
    if (pending || palette === chosen) return;
    const before = chosen;
    setError(null);
    setChosen(palette);
    showPalette(palette);
    start(async () => {
      const r = await setMyPalette(palette).catch(() => ({ ok: false as const, error: T.saveFailed }));
      if (r.ok) return;
      setError(r.error);
      setChosen(before);
      showPalette(before);
    });
  };

  return (
    <>
      <Card>
        <div role="radiogroup" aria-label={T.title}>
          {palettes.map((p) => (
            <button
              key={p}
              type="button"
              role="radio"
              aria-checked={p === chosen}
              onClick={() => choose(p)}
              className="sd-card-row flex min-h-12 w-full items-center gap-3 ps-4 text-start active:bg-fill"
            >
              <Swatch palette={p} />
              <span className="sd-card-row-text flex min-w-0 flex-1 items-center gap-3 py-3 pe-4">
                <span className="min-w-0 flex-1 truncate text-headline font-normal text-ink">{T.names[p]}</span>
                {p === chosen && <Icon name="check" className="text-link" weight={2.2} />}
              </span>
            </button>
          ))}
        </div>
      </Card>
      <SettingsText below>{T.note}</SettingsText>
      {error && <SettingsError inset>{error}</SettingsError>}
    </>
  );
}

/** Overlapping circles in the palette's own colors: (pattern,) main color, light tint, page or cards. */
function Swatch({ palette }: { palette: PaletteId }) {
  const circle = "h-5.5 w-5.5 rounded-full border border-black/8 not-first:-ms-1.5";
  const bg = (background: string): CSSProperties => ({ background });
  return (
    <span aria-hidden data-palette={palette} className="sd-swatch flex shrink-0">
      <span className={`${circle} sd-swatch-print`} style={bg("var(--sd-swatch-img)")} />
      <span className={circle} style={bg("var(--sd-accent)")} />
      <span className={circle} style={bg("var(--sd-swatch-3)")} />
      <span className={circle} style={bg("var(--sd-swatch-last)")} />
    </span>
  );
}
