"use client";
/**
 * Parts the calendar's windows share (New Appointment, Open Slot, Edit Appointment):
 * - TimeRows: the date (calendar icon), then from – to with the length ("1 h") at the end (clock icon).
 * - WindowError: the red message on top of a window; it scrolls into view when it appears (the ✓ is up there too).
 */
import { useEffect, useRef } from "react";
import { FieldGroup, FieldRow } from "@/components/ui/field-row";
import { FormError } from "@/components/ui/form";
import { useT } from "@/lib/i18n/client";

export type Times = { date: string; from: string; to: string };

const minutesOf = (time: string) => Number(time.slice(0, 2)) * 60 + Number(time.slice(3, 5));

export function TimeRows({ date, from, to, onChange }: Times & { onChange: (v: Times) => void }) {
  const t = useT();
  const length = from && to ? minutesOf(to) - minutesOf(from) : 0;
  const box = "sd-datetime sd-own-icon min-w-0 rounded-lg bg-fill px-2.5 py-1.5 text-base text-ink outline-none focus:shadow-[0_0_0_2px_var(--sd-accent)]";
  return (
    <FieldGroup>
      <FieldRow icon="calendar" label={t.ui.date}>
        <input type="date" aria-label={t.ui.date} dir="ltr" required className={box} value={date} onChange={(e) => onChange({ date: e.target.value, from, to })} />
      </FieldRow>
      <FieldRow icon="clock" label={`${t.ui.from} – ${t.ui.to}`}>
        <input type="time" aria-label={t.ui.from} dir="ltr" required className={box} value={from} onChange={(e) => onChange({ date, from: e.target.value, to })} />
        <span aria-hidden className="text-ink-2">–</span>
        <input type="time" aria-label={t.ui.to} dir="ltr" required className={box} value={to} onChange={(e) => onChange({ date, from, to: e.target.value })} />
        {length > 0 && <span className="ms-auto shrink-0 text-subhead text-ink-2">{t.calendar.duration(Math.floor(length / 60), length % 60)}</span>}
      </FieldRow>
    </FieldGroup>
  );
}

export function WindowError({ message }: { message?: string }) {
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (message) box.current?.scrollIntoView({ block: "nearest" });
  }, [message]);
  if (!message) return null;
  return <div ref={box} className="px-1"><FormError message={message} /></div>;
}
