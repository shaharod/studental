"use client";
/**
 * The windows a booking link offers, by day, each with a tick box (M2-F). All start ticked;
 * Meredith unticks the ones she doesn't want to offer. Select All · Clear above the list.
 */
import { DateTime } from "luxon";
import type { BookingWindow } from "@/lib/booking/types";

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
  // Group by local day, keeping the order (soonest first).
  const days: { label: string; windows: BookingWindow[] }[] = [];
  for (const w of windows) {
    const label = DateTime.fromISO(w.start, { zone: timeZone }).setLocale(formatLocale).toFormat("cccc d LLL");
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
        <span className="flex-1 text-zinc-600 dark:text-zinc-400">
          {ticked.size} of {windows.length} selected
        </span>
        <button type="button" className="font-medium underline" onClick={() => onChange(new Set(windows.map(windowKey)))}>
          Select All
        </button>
        <span aria-hidden className="text-zinc-400">·</span>
        <button type="button" className="font-medium underline" onClick={() => onChange(new Set())}>
          Clear
        </button>
      </div>
      <div className="flex max-h-72 flex-col gap-3 overflow-y-auto rounded-lg border border-zinc-300 p-3 dark:border-zinc-700">
        {days.map((d) => (
          <fieldset key={d.label} className="flex flex-col gap-1">
            <legend className="mb-1 font-medium">{d.label}</legend>
            {d.windows.map((w) => (
              <label key={windowKey(w)} className="flex min-h-9 cursor-pointer items-center gap-3 ps-1">
                <input
                  type="checkbox"
                  checked={ticked.has(windowKey(w))}
                  onChange={() => toggle(w)}
                  className="h-5 w-5 accent-zinc-900 dark:accent-zinc-100"
                />
                <span dir="ltr">
                  {time(w.start)}–{time(w.end)}
                </span>
              </label>
            ))}
          </fieldset>
        ))}
      </div>
    </div>
  );
}
