/**
 * A thin blue progress bar on a grey track (design pass, 2026-12-29). Read out as a percentage.
 * (courses/progress-bar.tsx, the old dark-grey/green one, switches to this in the Home/Courses steps.)
 */
export function ProgressBar({ percent, label }: { percent: number; label: string }) {
  const p = Math.max(0, Math.min(100, percent));
  return (
    <div
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={p}
      className="h-1.5 w-full overflow-hidden rounded-full bg-fill"
    >
      <div className="h-full rounded-full bg-accent transition-[width] duration-300 motion-reduce:transition-none" style={{ width: `${p}%` }} />
    </div>
  );
}
