"use client";
/**
 * The windows a booking link offers, by day, each with a tick box (M2-F). All start ticked;
 * Meredith unticks the ones she doesn't want to offer. Select All · Clear above the list.
 */
import { DateTime } from "luxon";
import { formatAs, formatTimeRange } from "@/lib/i18n/format";
import type { BookingWindow } from "@/lib/booking/types";
import { useT } from "@/lib/i18n/client";

/** A window's key in the ticked set. */
export const windowKey = (w: BookingWindow) => w.start;

export function WindowList({
  windows,
  ticked,
  onChange,
  timeZone,
  formatLocale,
}: {
  windows: BookingWindow[];
  ticked: Set<string>;
  onChange: (ticked: Set<string>) => void;
  timeZone: string;
  formatLocale: string;
}) {
  const t = useT();
  // Group by local day, keeping the order (soonest first).
  const days: { label: string; windows: BookingWindow[] }[] = [];
  for (const w of windows) {
    const label = formatAs("dayLong", w.start, { formatLocale, timeZone });
    const last = days.at(-1);
    if (last?.label === label) last.windows.push(w);
    else days.push({ label, windows: [w] });
  }
  const time = (iso: string) => DateTime.fromISO(iso, { zone: timeZone }).toFormat("HH:mm");

  function toggle(w: BookingWindow) {
    const next = new Set(ticked);
    if (next.has(windowKey(w))) next.delete(windowKey(w));
    else next.add(windowKey(w));
    onChange(next);
  }

  return (
    <div className="flex flex-col gap-2 text-sm">
      <div className="flex items-center gap-3">
        <span className="flex-1 text-ink-2">
          {t.booking.selected(ticked.size, windows.length)}
        </span>
        <button type="button" className="text-accent" onClick={() => onChange(new Set(windows.map(windowKey)))}>
          {t.booking.selectAll}
        </button>
        <span aria-hidden className="text-ink-3">·</span>
        <button type="button" className="text-accent" onClick={() => onChange(new Set())}>
          {t.booking.clear}
        </button>
      </div>
      <div className="flex max-h-72 flex-col gap-3 overflow-y-auto rounded-card bg-surface-2 p-3">
        {days.map((d) => (
          <fieldset key={d.label} className="flex flex-col gap-1">
            <legend className="mb-1.5 text-footnote font-medium text-ink-2">{d.label}</legend>
            {d.windows.map((w) => (
              <label key={windowKey(w)} className="flex min-h-9 cursor-pointer items-center gap-3 ps-1">
                <input
                  type="checkbox"
                  checked={ticked.has(windowKey(w))}
                  onChange={() => toggle(w)}
                  className="h-5 w-5 accent-accent"
                />
                <span dir="ltr">
                  {formatTimeRange(time(w.start), time(w.end), formatLocale)}
                </span>
              </label>
            ))}
          </fieldset>
        ))}
      </div>
    </div>
  );
}
