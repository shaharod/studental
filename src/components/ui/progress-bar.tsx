/**
 * Progress bars on a grey track (design pass, 2026-12-29). Read out as a percentage.
 * - ProgressBar: one color (blue by default; a requirement's own color on the course page).
 * - SplitProgressBar: a course's bar split into colored parts, one per requirement (2026-12-29),
 *   filled from the start; the grey part at the end is what's left.
 */
const TRACK = "flex w-full overflow-hidden rounded-full bg-fill";
const FILL = "h-full transition-[width] duration-300 motion-reduce:transition-none";

function clamp(percent: number): number {
  return Math.max(0, Math.min(100, percent));
}

export function ProgressBar({ percent, label, color }: { percent: number; label: string; color?: string }) {
  const p = clamp(percent);
  return (
    <div role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={p} className={`h-1.5 ${TRACK}`}>
      <div className={`rounded-full ${color ? "" : "bg-accent"} ${FILL}`} style={{ width: `${p}%`, background: color }} />
    </div>
  );
}

export function SplitProgressBar({
  segments,
  total,
  percent,
  label,
  size = "normal",
}: {
  /** The colored parts, in order; `value` is a share of `total`. */
  segments: { key: string; value: number; color: string }[];
  total: number;
  /** What's read out (the course's percent). */
  percent: number;
  label: string;
  size?: "normal" | "large";
}) {
  return (
    <div
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={clamp(percent)}
      className={`${size === "large" ? "h-2.5" : "h-1.5"} gap-[2px] ${TRACK}`}
    >
      {total > 0 &&
        segments.map((s) => (
          <div key={s.key} className={FILL} style={{ width: `${(s.value / total) * 100}%`, background: s.color }} />
        ))}
    </div>
  );
}
