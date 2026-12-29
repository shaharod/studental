"use client";
/**
 * How the Inbox page switches between its views (M2-H redesign): General (was Schedule), Bookings (each with its
 * unread count, none when 0) and Archive (no count).
 *  - Phone and narrow windows: `ViewTabs`, a row at the top of the list that looks like the calendar's Day | Week switch
 *    (components/ui/segmented.tsx: a white "window" slides to the chosen one), as real tabs.
 *  - Wide screens: `InboxSidebar`, a column of its own next to the list (from xl), Archive at the bottom of it
 *    (under a thin line).
 */
import type { CSSProperties } from "react";
import { ArchiveIcon } from "@/components/ui/icons";
import type { InboxView } from "@/lib/app-routes";
import type { InboxCounts } from "@/lib/inbox/types";
import { useT } from "@/lib/i18n/client";

const VIEWS: { value: InboxView; label: "schedule" | "bookings" | "archive" }[] = [
  { value: "schedule", label: "schedule" },
  { value: "bookings", label: "bookings" },
  { value: "archive", label: "archive" },
];

/** A view's unread count (0 for the Archive, or while not known). */
const countOf = (counts: InboxCounts | null, v: InboxView) => (v === "archive" || !counts ? 0 : counts[v]);

function Count({ n }: { n: number }) {
  if (n <= 0) return null;
  return (
    <span aria-hidden className="rounded-full bg-accent px-1.5 text-caption leading-5 font-semibold text-on-accent tabular-nums">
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
  const words = useT().inbox;
  const index = Math.max(0, VIEWS.findIndex((t) => t.value === value));
  const width = 100 / VIEWS.length;
  return (
    <div
      role="tablist"
      aria-label={words.title}
      className={`relative grid h-10 rounded-full bg-fill p-0.5 ${className}`}
      style={{ gridTemplateColumns: `repeat(${VIEWS.length}, minmax(0, 1fr))` }}
    >
      {/* The sliding window, under the labels. */}
      <span
        aria-hidden
        className="absolute top-0.5 bottom-0.5 start-0.5 translate-x-(--slide) rounded-full bg-thumb rtl:-translate-x-(--slide) shadow-sm transition-transform duration-200 ease-out motion-reduce:transition-none"
        style={{ width: `calc(${width}% - ${4 / VIEWS.length}px)`, "--slide": `${index * 100}%` } as CSSProperties}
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
            aria-label={words.boxes[t.label]}
            onClick={() => onChange(t.value)}
            className={`relative z-10 flex items-center justify-center gap-1.5 rounded-full px-2 text-subhead transition-colors duration-200 ${
              active ? "font-semibold text-ink" : "text-ink-2"
            }`}
          >
            {words.boxes[t.label]}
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
  const words = useT().inbox;
  const item = (v: InboxView, label: string, icon: React.ReactNode) => {
    const active = v === value;
    return (
      <button
        type="button"
        aria-current={active ? "page" : undefined}
        aria-label={label}
        onClick={() => onChange(v)}
        className={`flex w-full items-center min-h-10 gap-2.5 rounded-field px-3 text-start text-body ${
          active
            ? "bg-accent-tint font-semibold text-accent"
            : "text-ink hover:bg-fill"
        }`}
      >
        {icon && (
          <span aria-hidden className="flex w-5 justify-center">
            {icon}
          </span>
        )}
        <span className="flex-1">{label}</span>
        <Count n={countOf(counts, v)} />
      </button>
    );
  };
  return (
    <nav aria-label={words.title} className={`flex flex-col gap-1 ${className}`}>
      {item("schedule", words.boxes.schedule, null)}
      {item("bookings", words.boxes.bookings, null)}
      <div aria-hidden className="mx-3 my-2 h-[0.5px] bg-separator" />
      {item("archive", words.boxes.archive, <ArchiveIcon />)}
    </nav>
  );
}
