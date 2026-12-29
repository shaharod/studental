"use client";
/**
 * A simple pop-up window (a "dialog"), sliding up from the bottom on phones (a sheet with a small
 * grey bar on top, like iPhone sheets); in the middle of the screen on wider ones. Corner 20, round grey ✕.
 * Tapping the dark background or pressing Escape closes it.
 * hideTitle: no title row (and no ×); the title still names the window for screen readers.
 * narrow: a little narrower on wide screens (phones are full width either way: the width limit starts at sm).
 * Once the user taps the main button (Save, Book…) or the browser blocks a form as incomplete,
 * the window is marked "tried": every required field still empty then gets a red frame (globals.css).
 */
import { useEffect, useId, useState, type ReactNode } from "react";
import { CalendarIcon, ClockIcon, XIcon } from "./icons";
import { RequiredMark } from "./form";
import { FitLine } from "./fit-line";
import { useT } from "@/lib/i18n/client";

export function Dialog({
  title,
  onClose,
  children,
  hideTitle = false,
  narrow = false,
}: {
  title: string;
  onClose: () => void;
  children: ReactNode;
  hideTitle?: boolean;
  narrow?: boolean;
}) {
  const t = useT();
  const titleId = useId();
  const [tried, setTried] = useState(false);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 sm:items-center" onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={hideTitle ? undefined : titleId}
        aria-label={hideTitle ? title : undefined}
        onClick={(e) => e.stopPropagation()}
        onClickCapture={(e) => {
          const b = (e.target as HTMLElement).closest("button");
          if (b && (b.dataset.variant === "primary" || b.type === "submit")) setTried(true);
        }}
        onInvalidCapture={() => setTried(true)}
        className={`${tried ? "sd-tried " : ""}max-h-[90dvh] w-full ${narrow ? "sm:max-w-sm" : "sm:max-w-md"} overflow-y-auto rounded-t-sheet bg-surface px-5 pt-2 pb-5 text-ink sd-safe-bottom shadow-xl sm:rounded-sheet sm:pt-5`}
      >
        {/* The grabber bar of an iPhone sheet (phones only; looks only, the sheet doesn't drag). */}
        <div aria-hidden className="mx-auto mb-3 h-1.5 w-9 rounded-full bg-fill sm:hidden" />
        {!hideTitle && (
          <div className="mb-4 flex items-center justify-between gap-4">
            <FitLine as="h2" id={titleId} className="text-title text-ink">{title}</FitLine>
            <button
              type="button"
              onClick={onClose}
              aria-label={t.common.close}
              title={t.common.close}
              className="sd-press flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-fill text-ink-2"
            >
              <XIcon size={14} />
            </button>
          </div>
        )}
        {children}
      </div>
    </div>
  );
}

// Button moved to ./button.tsx (design pass); re-exported here so existing imports keep working.
export { Button } from "./button";

/** A group of radio buttons shown as a segmented switch. */
export function Choice<T extends string>({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: T;
  options: { value: T; label: string; disabled?: boolean }[];
  onChange: (v: T) => void;
}) {
  return (
    <fieldset className="flex flex-col gap-1.5">
      <legend className="mb-1.5 text-footnote font-medium text-ink-2">{label}</legend>
      <div className="flex gap-0.5 rounded-full bg-fill p-0.5">
        {options.map((o) => (
          <label
            key={o.value}
            className={`flex-1 cursor-pointer rounded-full px-3 py-1.5 text-center text-subhead transition-colors ${
              value === o.value ? "bg-thumb font-semibold text-ink shadow-sm" : "text-ink-2"
            } ${o.disabled ? "opacity-40" : ""}`}
          >
            <input
              type="radio"
              className="sr-only"
              checked={value === o.value}
              disabled={o.disabled}
              onChange={() => onChange(o.value)}
            />
            {o.label}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

/** Date + from + to fields, in the calendar's time zone. icons: our own small calendar / clock at the right of each box. */
export function TimeFields({
  date,
  from,
  to,
  icons = false,
  onChange,
}: {
  date: string;
  from: string;
  to: string;
  icons?: boolean;
  onChange: (v: { date: string; from: string; to: string }) => void;
}) {
  const t = useT();
  // min-w-0 + w-full: phones give date/time boxes a wide built-in minimum, which pushed
  // "To" off the screen. This lets each box shrink to its column. On iPhones that isn't
  // enough (the boxes overlapped): `sd-datetime` drops their built-in look there (globals.css).
  // With icons, the browser's own picker sign is made see-through (still tappable on a computer)
  // and ours is drawn over it (`sd-own-icon`, globals.css); phones show none of their own.
  const input = `sd-datetime sd-input min-w-0 !py-2 text-base ${icons ? "sd-own-icon !ps-2 !pe-6" : "!px-2"}`;
  const icon = (sign: ReactNode) =>
    icons && (
      <span className="pointer-events-none absolute inset-y-0 end-2 flex items-center text-ink-2">
        {sign}
      </span>
    );
  return (
    <div className="grid grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)_minmax(0,1fr)] gap-2 text-sm">
      <label className="flex min-w-0 flex-col gap-1.5">
        <span className="text-footnote font-medium text-ink-2">{t.ui.date}<RequiredMark /></span>
        <span className="relative" dir="ltr">
          <input type="date" className={input} value={date} onChange={(e) => onChange({ date: e.target.value, from, to })} required />
          {icon(<CalendarIcon size={14} />)}
        </span>
      </label>
      <label className="flex min-w-0 flex-col gap-1.5">
        <span className="text-footnote font-medium text-ink-2">{t.ui.from}<RequiredMark /></span>
        <span className="relative" dir="ltr">
          <input type="time" className={input} value={from} onChange={(e) => onChange({ date, from: e.target.value, to })} required />
          {icon(<ClockIcon size={14} />)}
        </span>
      </label>
      <label className="flex min-w-0 flex-col gap-1.5">
        <span className="text-footnote font-medium text-ink-2">{t.ui.to}<RequiredMark /></span>
        <span className="relative" dir="ltr">
          <input type="time" className={input} value={to} onChange={(e) => onChange({ date, from, to: e.target.value })} required />
          {icon(<ClockIcon size={14} />)}
        </span>
      </label>
    </div>
  );
}
