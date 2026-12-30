"use client";

/**
 * One line of names in a calendar block ("with Lexie", "Lexie · מרגריטה"), cut with "…" when it doesn't fit.
 * Each name is cut at ITS OWN end, whatever the screen's direction (user, 2026-12-30): "Alexan…" and
 * "מרגריטה-אלכ…", never the last letters. A plain line can't do that (the "…" goes where the SCREEN's line
 * ends), so the line is split into runs of one direction each, laid out side by side; each run cuts itself.
 * A later run gives up its room first (much larger flex-shrink), so the line is still cut from its end.
 * A separator (" · ") belongs to the run after it but stays outside that run's direction (it shows between
 * the two names in either screen direction) and goes together with that run.
 * A run left with no room for even one letter and "…" is dropped (measured after drawing); then the line is
 * drawn again without it and the runs after it, the last kept run ending in " …" ("with …", or "wit…"
 * when even that doesn't fit): never a sliced letter, and always a "…" where something was left out.
 */
import { useLayoutEffect, useRef, useState } from "react";
import { directionRuns } from "@/lib/i18n/bidi";

const SHRINK_STEP = 1000;
const MORE = "\u00a0…";
/** A run narrower than this (in em: about one letter and "…") is dropped. */
const MIN_RUN_EM = 1.6;

type Piece = { gap: string; text: string; dir: "rtl" | "ltr" | "none" };

function piecesOf(text: string): Piece[] {
  const out: Piece[] = [];
  let gap = "";
  for (const r of directionRuns(text)) {
    if (r.dir === "none") gap += r.text;
    else {
      out.push({ gap, text: r.text, dir: r.dir });
      gap = "";
    }
  }
  if (gap) out.push({ gap, text: "", dir: "none" });
  return out;
}

export function CutLine({ text, className = "" }: { text: string; className?: string }) {
  const line = useRef<HTMLDivElement>(null);
  // The first piece dropped (then only the pieces before it are drawn), at this line width.
  const [drop, setDrop] = useState<{ at: number; width: number } | null>(null);
  const all = piecesOf(text);

  useLayoutEffect(() => {
    const el = line.current;
    if (!el) return;
    const check = () => {
      if (drop) {
        if (el.clientWidth !== drop.width) setDrop(null); // the width changed: measure the whole line again
        return;
      }
      const em = parseFloat(getComputedStyle(el).fontSize) || 10;
      const runs = Array.from(el.querySelectorAll<HTMLElement>("[data-run]"));
      const first = runs.findIndex((r) => r.scrollWidth > r.clientWidth && r.clientWidth < MIN_RUN_EM * em);
      if (first > 0) setDrop({ at: Number(runs[first].dataset.run), width: el.clientWidth });
    };
    check();
    const watch = new ResizeObserver(check);
    watch.observe(el);
    return () => watch.disconnect();
  }, [text, drop]);

  let shown = all;
  if (drop) {
    shown = all.slice(0, drop.at);
    const last = shown[shown.length - 1];
    if (last) shown = [...shown.slice(0, -1), { ...last, text: last.text + MORE }];
  }

  return (
    <div className={className}>
      <div ref={line} className="sd-cut-line">
        {shown.map((p, i) => (
          <span key={i} className="sd-cut-piece" style={{ flexShrink: SHRINK_STEP ** i }}>
            {p.gap && <span className="sd-cut-gap">{p.gap}</span>}
            {p.text && (
              <span data-run={i} dir={p.dir === "none" ? undefined : p.dir} className="sd-cut-run">
                {p.text}
              </span>
            )}
          </span>
        ))}
      </div>
    </div>
  );
}
