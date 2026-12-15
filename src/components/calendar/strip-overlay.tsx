"use client";
/**
 * What stays put while the weeks slide (calendar-view.tsx draws three weeks side by side):
 *  - the hours column at the left, like Apple Calendar: each hour's label on its line,
 *  - the corner above it: the month and year of the dates shown,
 *  - "now": the time in a red pill in the hours column and a faded red line across the days,
 *    on EVERY week (today's column also gets FullCalendar's solid red line with a dot).
 *
 * It lies on top of FullCalendar (which keeps an empty hours column of the same width) and reads
 * where FullCalendar drew each hour, so the labels sit exactly on the lines.
 */
import { useEffect, useLayoutEffect, useState, type RefObject } from "react";
import { toLocalParts } from "@/lib/calendar/time";

type Hour = { time: string; top: number; height: number };

export function StripOverlay({
  stripRef,
  layoutKey,
  timeZone,
  formatLocale,
  shownStart,
  rowMin,
  clockTickSec,
}: {
  /** The box holding FullCalendar (and this overlay). */
  stripRef: RefObject<HTMLElement | null>;
  /** Changes whenever FullCalendar may have drawn the hours anew (dates, view, size). */
  layoutKey: string;
  timeZone: string;
  formatLocale: string;
  /** The first day shown (for the month and year in the corner). */
  shownStart: string | null;
  /** Minutes per hour row (config calendar.rowMin). */
  rowMin: number;
  /** Move the "now" line this often (seconds). */
  clockTickSec: number;
}) {
  const [hours, setHours] = useState<Hour[]>([]);
  const [headerHeight, setHeaderHeight] = useState(0);
  const [now, setNow] = useState<number | null>(null);

  // Where FullCalendar drew each hour, relative to the box (again when anything changes size).
  useLayoutEffect(() => {
    const box = stripRef.current;
    if (!box) return;
    const measure = () => {
      const top0 = box.getBoundingClientRect().top;
      const lanes = [...box.querySelectorAll<HTMLElement>("td.fc-timegrid-slot-lane")];
      const next = lanes.map((lane) => {
        const r = lane.getBoundingClientRect();
        return { time: (lane.dataset.time ?? "").slice(0, 5), top: r.top - top0, height: r.height };
      });
      setHours((old) => (JSON.stringify(old) === JSON.stringify(next) ? old : next));
      const header = box.querySelector<HTMLElement>(".fc-col-header");
      setHeaderHeight(header?.offsetHeight ?? 0);
    };
    measure();
    const watch = new ResizeObserver(measure);
    watch.observe(box);
    return () => watch.disconnect();
  }, [stripRef, layoutKey]);

  // The clock, every clockTickSec (not while rendering on the server).
  useEffect(() => {
    const tick = () => setNow(Date.now());
    tick();
    const timer = setInterval(tick, clockTickSec * 1000);
    return () => clearInterval(timer);
  }, [clockTickSec]);

  // "Now" inside the hours shown: its height in the grid.
  let nowTop: number | null = null;
  let nowLabel = "";
  if (now !== null && hours.length > 0) {
    nowLabel = toLocalParts(new Date(now).toISOString(), timeZone).time;
    const [h, m] = nowLabel.split(":").map(Number);
    const minutes = h * 60 + m;
    const minutesOf = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5));
    const row = hours.find((r) => minutes >= minutesOf(r.time) && minutes < minutesOf(r.time) + rowMin);
    if (row) nowTop = row.top + ((minutes - minutesOf(row.time)) / rowMin) * row.height;
  }

  const month = shownStart
    ? new Intl.DateTimeFormat(formatLocale, { month: "short", timeZone }).format(new Date(shownStart))
    : "";
  const year = shownStart
    ? new Intl.DateTimeFormat(formatLocale, { year: "numeric", timeZone }).format(new Date(shownStart))
    : "";

  return (
    <div className="sd-strip-overlay" aria-hidden={false}>
      {/* The faded "now" line across every day, on every week. */}
      {nowTop !== null && <div className="sd-now-across" style={{ top: nowTop }} />}
      {/* The hours column (stays at the left while the days slide). */}
      <div className="sd-hours">
        {hours.map((h, i) => (
          <span
            key={h.time}
            className={`sd-hour ${i === 0 ? "sd-hour-first" : ""}`}
            // An hour label right next to "now" hides behind the pill (like Apple Calendar).
            style={{ top: h.top, visibility: nowTop !== null && Math.abs(h.top - nowTop) < h.height / 3 ? "hidden" : undefined }}
          >
            {h.time}
          </span>
        ))}
        {nowTop !== null && (
          <span className="sd-now-band" style={{ top: nowTop }}>
            <span className="sd-now-pill">{nowLabel}</span>
          </span>
        )}
      </div>
      {/* The corner above the hours: month and year of the dates shown. */}
      <div className="sd-corner" style={{ height: headerHeight }} aria-label={`${month} ${year}`}>
        <span className="text-xs text-zinc-500 dark:text-zinc-400">{month}</span>
        <span className="flex h-7 items-center text-xs font-medium">{year}</span>
      </div>
    </div>
  );
}
