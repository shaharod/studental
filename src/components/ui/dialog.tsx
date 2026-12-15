"use client";
/**
 * A simple pop-up window (a "dialog"), sliding up from the bottom on phones.
 * Tapping the dark background or pressing Escape closes it.
 * hideTitle: no title row (and no ×); the title still names the window for screen readers.
 * narrow: a little narrower on wide screens (phones are full width either way).
 * Once the user taps the main button (Save, Book…) or the browser blocks a form as incomplete,
 * the window is marked "tried": every required field still empty then gets a red frame (globals.css).
 */
import { useEffect, useId, useState, type ReactNode } from "react";
import { CalendarIcon, ClockIcon } from "./icons";
import { RequiredMark } from "./form";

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
        className={`${tried ? "sd-tried " : ""}max-h-[90dvh] w-full ${narrow ? "max-w-sm" : "max-w-md"} overflow-y-auto rounded-t-2xl bg-white p-5 sd-safe-bottom shadow-xl sm:rounded-2xl dark:bg-zinc-900`}
      >
        {!hideTitle && (
          <div className="mb-4 flex items-center justify-between gap-4">
            <h2 id={titleId} className="text-lg font-semibold">{title}</h2>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close"
              className="-me-2 flex h-10 w-10 items-center justify-center rounded-full text-2xl leading-none text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-800"
            >
              ×
            </button>
          </div>
        )}
        {children}
      </div>
    </div>
  );
}

type ButtonProps = React.ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: "primary" | "secondary" | "danger";
  /** "small": as wide as its text, smaller letters (e.g. Account Settings screens). */
  size?: "normal" | "small";
}

export function Button({ variant = "secondary", size = "normal", className = "", ...props }: ButtonProps) {
  const styles = {
    primary: "bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900",
    secondary: "border border-zinc-300 dark:border-zinc-700",
    danger: "border border-red-300 text-red-700 dark:border-red-800 dark:text-red-300",
  }[variant];
  return (
    <button
      type="button"
      data-variant={variant}
      {...props}
      className={`rounded-lg font-medium disabled:opacity-50 ${size === "small" ? "self-start px-3 py-1.5 text-sm" : "px-4 py-2"} ${styles} ${className}`}
    />
  );
}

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
    <fieldset className="flex flex-col gap-1 text-sm">
      <legend className="mb-1 font-medium">{label}</legend>
      <div className="flex gap-2">
        {options.map((o) => (
          <label
            key={o.value}
            className={`flex-1 cursor-pointer rounded-lg border px-3 py-2 text-center ${
              value === o.value
                ? "border-zinc-900 bg-zinc-900 text-white dark:border-zinc-100 dark:bg-zinc-100 dark:text-zinc-900"
                : "border-zinc-300 dark:border-zinc-700"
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
  stepMin,
  icons = false,
  onChange,
}: {
  date: string;
  from: string;
  to: string;
  stepMin: number;
  icons?: boolean;
  onChange: (v: { date: string; from: string; to: string }) => void;
}) {
  // min-w-0 + w-full: phones give date/time boxes a wide built-in minimum, which pushed
  // "To" off the screen. This lets each box shrink to its column. On iPhones that isn't
  // enough (the boxes overlapped): `sd-datetime` drops their built-in look there (globals.css).
  // With icons, the browser's own picker sign is made see-through (still tappable on a computer)
  // and ours is drawn over it (`sd-own-icon`, globals.css); phones show none of their own.
  const input = `sd-datetime w-full min-w-0 rounded-lg border border-zinc-300 bg-white py-2 text-base dark:border-zinc-700 dark:bg-zinc-900 ${
    icons ? "sd-own-icon pl-2 pr-6" : "px-2"
  }`;
  const icon = (sign: ReactNode) =>
    icons && (
      <span className="pointer-events-none absolute inset-y-0 right-2 flex items-center text-zinc-900 dark:text-zinc-100">
        {sign}
      </span>
    );
  return (
    <div className="grid grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)_minmax(0,1fr)] gap-2 text-sm" dir="ltr">
      <label className="flex min-w-0 flex-col gap-1">
        <span className="font-medium">Date<RequiredMark /></span>
        <span className="relative">
          <input type="date" className={input} value={date} onChange={(e) => onChange({ date: e.target.value, from, to })} required />
          {icon(<CalendarIcon size={14} />)}
        </span>
      </label>
      <label className="flex min-w-0 flex-col gap-1">
        <span className="font-medium">From<RequiredMark /></span>
        <span className="relative">
          <input type="time" step={stepMin * 60} className={input} value={from} onChange={(e) => onChange({ date, from: e.target.value, to })} required />
          {icon(<ClockIcon size={14} />)}
        </span>
      </label>
      <label className="flex min-w-0 flex-col gap-1">
        <span className="font-medium">To<RequiredMark /></span>
        <span className="relative">
          <input type="time" step={stepMin * 60} className={input} value={to} onChange={(e) => onChange({ date, from, to: e.target.value })} required />
          {icon(<ClockIcon size={14} />)}
        </span>
      </label>
    </div>
  );
}
