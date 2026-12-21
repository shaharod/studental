"use client";
/**
 * The Inbox's two tabs, Schedule | Bookings (M2-H), with each tab's unread count. Looks like the
 * calendar's Day | Week switch (components/ui/segmented.tsx: a white "window" slides to the chosen
 * one), but they are real tabs for screen readers (role="tab"), named "Schedule" / "Bookings".
 */
import type { InboxBox, InboxCounts } from "@/lib/inbox/types";

const TABS: { value: InboxBox; label: string }[] = [
  { value: "schedule", label: "Schedule" },
  { value: "bookings", label: "Bookings" },
];

export function InboxTabs({
  value,
  counts,
  onChange,
  className = "",
}: {
  value: InboxBox;
  /** null = not known yet (still loading): no numbers. */
  counts: InboxCounts | null;
  onChange: (box: InboxBox) => void;
  className?: string;
}) {
  const index = Math.max(0, TABS.findIndex((t) => t.value === value));
  const width = 100 / TABS.length;
  return (
    <div
      role="tablist"
      aria-label="Inbox"
      className={`relative grid rounded-xl bg-zinc-100 p-1 dark:bg-zinc-800 ${className}`}
      style={{ gridTemplateColumns: `repeat(${TABS.length}, minmax(0, 1fr))` }}
    >
      {/* The sliding window, under the labels. */}
      <span
        aria-hidden
        className="absolute top-1 bottom-1 left-1 rounded-lg bg-white shadow-sm transition-transform duration-200 ease-out dark:bg-zinc-950"
        style={{ width: `calc(${width}% - ${8 / TABS.length}px)`, transform: `translateX(${index * 100}%)` }}
      />
      {TABS.map((t) => {
        const active = t.value === value;
        const count = counts?.[t.value] ?? 0;
        return (
          <button
            key={t.value}
            type="button"
            role="tab"
            id={`inbox-tab-${t.value}`}
            aria-selected={active}
            aria-controls="inbox-tab-panel"
            aria-label={t.label}
            onClick={() => onChange(t.value)}
            className={`relative z-10 flex items-center justify-center gap-1.5 rounded-lg px-3 py-1.5 text-sm transition-colors duration-200 ${
              active ? "font-medium text-zinc-900 dark:text-zinc-100" : "text-zinc-500 dark:text-zinc-400"
            }`}
          >
            {t.label}
            {count > 0 && (
              <span
                aria-hidden
                className="rounded-full bg-zinc-200 px-1.5 text-xs font-medium leading-5 text-zinc-700 dark:bg-zinc-700 dark:text-zinc-200"
              >
                {count}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}
