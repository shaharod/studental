/**
 * A round progress ring on a grey track, read out as a percentage. A course's ring is split into colored
 * parts, one per requirement (lib/courses/progress progressSegments); a requirement's ring has one part.
 * It starts at the top and fills clockwise (in Hebrew too, like the design). `children` show in the middle.
 */
import type { ReactNode } from "react";

export function ProgressRing({
  size,
  stroke,
  segments,
  total,
  percent,
  label,
  children,
}: {
  /** Outer size and the ring's thickness (px). */
  size: number;
  stroke: number;
  /** The colored parts, in order; `value` is a share of `total`. */
  segments: { key: string; value: number; color: string }[];
  total: number;
  /** What's read out. */
  percent: number;
  label: string;
  children?: ReactNode;
}) {
  const r = (size - stroke) / 2;
  const round = 2 * Math.PI * r;
  const shown = total > 0 ? segments.filter((s) => s.value > 0) : [];
  // A small gap between neighbours (none when one color fills the ring).
  const gap = shown.length > 1 ? stroke * 0.4 : 0;
  const parts = shown.map((s, i) => {
    const before = shown.slice(0, i).reduce((sum, x) => sum + x.value, 0);
    return { ...s, length: Math.max((round * s.value) / total - gap, 1), start: (round * before) / total };
  });
  const circle = { cx: size / 2, cy: size / 2, r, fill: "none", strokeWidth: stroke };
  return (
    <span
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.max(0, Math.min(100, percent))}
      className="relative inline-flex shrink-0 items-center justify-center"
      style={{ width: size, height: size }}
    >
      <svg aria-hidden width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="absolute inset-0 -rotate-90">
        <circle {...circle} className="stroke-fill" />
        {parts.map((p) => (
          <circle
            key={p.key}
            {...circle}
            stroke={p.color}
            strokeDasharray={`${p.length} ${round}`}
            strokeDashoffset={-p.start}
            className="transition-[stroke-dasharray] duration-300 motion-reduce:transition-none"
          />
        ))}
      </svg>
      {children !== undefined && <span className="relative flex flex-col items-center">{children}</span>}
    </span>
  );
}
