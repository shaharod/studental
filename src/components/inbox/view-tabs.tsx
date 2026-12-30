"use client";
/**
 * The Inbox's two boxes (redesign 2): General | Bookings, each with its unread count (none when 0). A switch
 * that looks like the calendar's Day | Week (a white "window" slides to the chosen one), as real tabs.
 * The Archive is a button of its own next to the title.
 */
import type { InboxBox, InboxCounts } from "@/lib/inbox/types";
import { useT } from "@/lib/i18n/client";

const BOXES: InboxBox[] = ["schedule", "bookings"];

export function ViewTabs({
  value,
  counts,
  onChange,
  panelId,
}: {
  value: InboxBox;
  /** null = not known yet (still loading): no numbers. */
  counts: InboxCounts | null;
  onChange: (v: InboxBox) => void;
  /** The list these tabs control. */
  panelId: string;
}) {
  const words = useT().inbox;
  return (
    <div role="tablist" aria-label={words.title} className="relative grid h-10 grid-cols-2 rounded-full bg-fill p-0.5">
      {/* The sliding window, under the labels. */}
      <span
        aria-hidden
        className={`absolute start-0.5 top-0.5 bottom-0.5 w-[calc(50%-2px)] rounded-full bg-thumb shadow-[0_1px_3px_rgb(0_0_0/0.12)] transition-transform duration-200 ease-out motion-reduce:transition-none ${
          value === BOXES[1] ? "translate-x-full rtl:-translate-x-full" : ""
        }`}
      />
      {BOXES.map((v) => {
        const active = v === value;
        const n = counts?.[v] ?? 0;
        return (
          <button
            key={v}
            type="button"
            role="tab"
            aria-selected={active}
            aria-controls={panelId}
            aria-label={words.boxes[v]}
            onClick={() => onChange(v)}
            className={`sd-press relative z-10 flex items-center justify-center gap-1.5 rounded-full px-2 text-subhead text-ink ${active ? "font-semibold" : ""}`}
          >
            <span className="sd-press-text">{words.boxes[v]}</span>
            {n > 0 && (
              <span aria-hidden className="flex h-4.5 min-w-4.5 items-center justify-center rounded-full bg-accent px-1.25 text-[0.6875rem] font-semibold text-on-accent tabular-nums">
                {n}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}
