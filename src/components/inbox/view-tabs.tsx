"use client";
/**
 * How the Inbox page switches between its views (M2-H redesign): General (was Schedule), Bookings (each with its
 * unread count, none when 0) and Archive (no count).
 *  - Phone: `ViewTabs`, a row at the top of the list that looks like the calendar's Day | Week switch
 *    (components/ui/segmented.tsx: a white "window" slides to the chosen one), as real tabs.
 *  - Wide screens: `InboxSidebar`, a side bar on the left like Gmail's, Archive at the bottom of it
 *    (under a thin line).
 */
import { ArchiveIcon } from "@/components/ui/icons";
import type { InboxView } from "@/lib/app-routes";
import type { InboxCounts } from "@/lib/inbox/types";

const VIEWS: { value: InboxView; label: string }[] = [
  { value: "schedule", label: "General" },
  { value: "bookings", label: "Bookings" },
  { value: "archive", label: "Archive" },
];

/** A view's unread count (0 for the Archive, or while not known). */
const countOf = (counts: InboxCounts | null, v: InboxView) => (v === "archive" || !counts ? 0 : counts[v]);

function Count({ n, active }: { n: number; active?: boolean }) {
  if (n <= 0) return null;
  return (
    <span
      aria-hidden
      className={`rounded-full px-1.5 text-xs font-medium leading-5 ${
        active ? "bg-zinc-200 text-zinc-800 dark:bg-zinc-700 dark:text-zinc-100" : "bg-zinc-200 text-zinc-700 dark:bg-zinc-700 dark:text-zinc-200"
      }`}
    >
      {n}
    </span>
  );
}

export function ViewTabs({
  value,
  counts,
  onChange,
  panelId,
  className = "",
}: {
  value: InboxView;
  /** null = not known yet (still loading): no numbers. */
  counts: InboxCounts | null;
  onChange: (v: InboxView) => void;
  /** The list these tabs control. */
  panelId: string;
  className?: string;
}) {
  const index = Math.max(0, VIEWS.findIndex((t) => t.value === value));
  const width = 100 / VIEWS.length;
  return (
    <div
      role="tablist"
      aria-label="Inbox"
      className={`relative grid rounded-xl bg-zinc-100 p-1 dark:bg-zinc-800 ${className}`}
      style={{ gridTemplateColumns: `repeat(${VIEWS.length}, minmax(0, 1fr))` }}
    >
      {/* The sliding window, under the labels. */}
      <span
        aria-hidden
        className="absolute top-1 bottom-1 left-1 rounded-lg bg-white shadow-sm transition-transform duration-200 ease-out dark:bg-zinc-950"
        style={{ width: `calc(${width}% - ${8 / VIEWS.length}px)`, transform: `translateX(${index * 100}%)` }}
      />
      {VIEWS.map((t) => {
        const active = t.value === value;
        return (
          <button
            key={t.value}
            type="button"
            role="tab"
            aria-selected={active}
            aria-controls={panelId}
            aria-label={t.label}
            onClick={() => onChange(t.value)}
            className={`relative z-10 flex items-center justify-center gap-1.5 rounded-lg px-2 py-1.5 text-sm transition-colors duration-200 ${
              active ? "font-medium text-zinc-900 dark:text-zinc-100" : "text-zinc-500 dark:text-zinc-400"
            }`}
          >
            {t.label}
            <Count n={countOf(counts, t.value)} />
          </button>
        );
      })}
    </div>
  );
}

export function InboxSidebar({
  value,
  counts,
  onChange,
  className = "",
}: {
  value: InboxView;
  counts: InboxCounts | null;
  onChange: (v: InboxView) => void;
  className?: string;
}) {
  const item = (v: InboxView, label: string, icon: React.ReactNode) => {
    const active = v === value;
    return (
      <button
        type="button"
        aria-current={active ? "page" : undefined}
        aria-label={label}
        onClick={() => onChange(v)}
        className={`flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-sm ${
          active
            ? "bg-zinc-100 font-medium text-zinc-900 dark:bg-zinc-800 dark:text-zinc-100"
            : "text-zinc-600 hover:bg-zinc-50 dark:text-zinc-400 dark:hover:bg-zinc-900"
        }`}
      >
        {icon && (
          <span aria-hidden className="flex w-5 justify-center text-zinc-500 dark:text-zinc-400">
            {icon}
          </span>
        )}
        <span className="flex-1">{label}</span>
        <Count n={countOf(counts, v)} active={active} />
      </button>
    );
  };
  return (
    <nav aria-label="Inbox" className={`flex flex-col gap-1 ${className}`}>
      {item("schedule", "General", null)}
      {item("bookings", "Bookings", null)}
      <div aria-hidden className="mx-3 my-2 h-px bg-zinc-200 dark:bg-zinc-800" />
      {item("archive", "Archive", <ArchiveIcon />)}
    </nav>
  );
}
