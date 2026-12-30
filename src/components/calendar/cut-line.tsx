/**
 * One line of names in a calendar block ("with Lexie", "Lexie · מרגריטה"), cut with "…" when it doesn't fit.
 * Each name is cut at ITS OWN end, whatever the screen's direction (user, 2026-12-30): "Alexan…" and
 * "מרגריטה-אלכ…", never the last letters. A plain line can't do that (the "…" goes where the SCREEN's line
 * ends), so the line is split into runs of one direction each, laid out side by side; each run cuts itself.
 * A later run gives up its room first (much larger flex-shrink), so the line is still cut from its end:
 * "with מרגר…", not "w… מרגריטה". A separator (" · ") is put at the start of the run after it, so it
 * shows as long as that name does and goes with it.
 */
import { directionRuns, type Run } from "@/lib/i18n/bidi";

const SHRINK_STEP = 1000;

function pieces(text: string): Run[] {
  const runs = directionRuns(text);
  const out: Run[] = [];
  for (let i = 0; i < runs.length; i++) {
    const r = runs[i];
    const next = runs[i + 1];
    if (r.dir === "none" && r.text.trim() && next && next.dir !== "none") {
      out.push({ text: r.text + next.text, dir: next.dir });
      i++;
    } else out.push(r);
  }
  return out;
}

export function CutLine({ text, className = "" }: { text: string; className?: string }) {
  let k = 0;
  return (
    <div className={`sd-cut ${className}`}>
      {pieces(text).map((r, i) =>
        r.dir === "none" ? (
          <span key={i} className="sd-cut-gap">{r.text}</span>
        ) : (
          <span key={i} dir={r.dir} className="sd-cut-run" style={{ flexShrink: SHRINK_STEP ** k++ }}>{r.text}</span>
        ),
      )}
    </div>
  );
}
