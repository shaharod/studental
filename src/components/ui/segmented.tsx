"use client";
/**
 * A switch between a few choices (like "Day | Week"). The chosen one is marked by
 * a "window" that slides over to it.
 */
type Option<T extends string> = { value: T; label: string };

export function Segmented<T extends string>({
  label,
  value,
  options,
  onChange,
  dark = false,
  capsule = false,
  className = "",
}: {
  label: string;
  value: T;
  options: readonly Option<T>[];
  onChange: (value: T) => void;
  /** dark = the sliding window is black (for the main mode switch); otherwise white. */
  dark?: boolean;
  /** The design-pass look: a round grey track with a white raised thumb (screens switch to it step by step). */
  capsule?: boolean;
  className?: string;
}) {
  const index = Math.max(0, options.findIndex((o) => o.value === value));
  const width = 100 / options.length;
  return (
    <div
      role="group"
      aria-label={label}
      className={`relative grid ${capsule ? "h-8 rounded-full bg-fill p-0.5" : "rounded-xl bg-zinc-100 p-1 dark:bg-zinc-800"} ${className}`}
      style={{ gridTemplateColumns: `repeat(${options.length}, minmax(0, 1fr))` }}
    >
      {/* The sliding window, under the labels. */}
      <span
        aria-hidden
        className={`absolute ${capsule ? "top-0.5 bottom-0.5 left-0.5" : "top-1 bottom-1 left-1"} shadow-sm transition-transform duration-200 ease-out motion-reduce:transition-none ${
          capsule
            ? "rounded-full bg-thumb"
            : `rounded-lg ${dark ? "bg-zinc-900 dark:bg-zinc-100" : "bg-white dark:bg-zinc-950"}`
        }`}
        style={{ width: `calc(${width}% - ${(capsule ? 4 : 8) / options.length}px)`, transform: `translateX(${index * 100}%)` }}
      />
      {options.map((o) => {
        const active = o.value === value;
        return (
          <button
            key={o.value}
            type="button"
            aria-pressed={active}
            onClick={() => onChange(o.value)}
            className={`relative z-10 px-3 transition-colors duration-200 ${
              capsule
                ? `rounded-full text-subhead ${active ? "font-semibold text-ink" : "text-ink-2"}`
                : `rounded-lg py-1.5 text-sm ${active
                ? dark
                  ? "font-medium text-white dark:text-zinc-900"
                  : "font-medium text-zinc-900 dark:text-zinc-100"
                : "text-zinc-500 dark:text-zinc-400"}`
            }`}
          >
            {o.label}
          </button>
        );
      })}
    </div>
  );
}
