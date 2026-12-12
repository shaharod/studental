/**
 * A thin progress bar: dark grey while in progress, green when complete
 * (green = "good", as on the calendar). Read out as a percentage by screen readers.
 */
export function ProgressBar({ percent, complete, label }: { percent: number; complete: boolean; label: string }) {
  return (
    <div
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={percent}
      className="h-1.5 w-full overflow-hidden rounded-full bg-zinc-200 dark:bg-zinc-800"
    >
      <div
        className={`h-full rounded-full transition-[width] duration-300 ${
          complete ? "bg-green-600 dark:bg-green-500" : "bg-zinc-800 dark:bg-zinc-300"
        }`}
        style={{ width: `${percent}%` }}
      />
    </div>
  );
}
