/** Overlapping circles in a palette's own colors: (pattern,) main color, light tint, page or cards. */
import type { CSSProperties } from "react";
import type { PaletteId } from "@/config/app.config";

/** `small` (at most three circles): next to the palette's name in Account Settings' list. */
export function Swatch({ palette, small = false }: { palette: PaletteId; small?: boolean }) {
  const circle = `rounded-full border border-swatch-line ${small ? "h-3.5 w-3.5 not-first:-ms-1" : "h-5.5 w-5.5 not-first:-ms-1.5"}`;
  const bg = (background: string): CSSProperties => ({ background });
  return (
    <span aria-hidden data-palette={palette} className="sd-swatch flex shrink-0">
      <span className={`${circle} sd-swatch-print`} style={bg("var(--sd-swatch-img)")} />
      <span className={circle} style={bg("var(--sd-accent)")} />
      <span className={`${circle} ${small ? "sd-swatch-3rd" : ""}`} style={bg("var(--sd-swatch-3)")} />
      <span className={circle} style={bg("var(--sd-swatch-last)")} />
    </span>
  );
}
