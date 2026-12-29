"use client";
/**
 * The calendar's "Show ▾" button (M2-B3, user's design 2026-12-14). It replaced the color key.
 * Tapping it opens a small panel with two groups of boxes:
 *
 *   OPEN SLOTS        Select All · Clear
 *     [■] Both open: Lexie      (green: times Lexie and I are both open)
 *     [ ] Just Mine            (pale grey: my open slots no partner shares; off by default)
 *   APPOINTMENTS      Select All · Clear
 *     [■] With Lexie
 *     [■] Without a Partner
 *
 * On a phone it's a sheet from the bottom of the screen; on a wider screen a drop-down under the button.
 * With no partners: only "Without a Partner" and "Add a Partner ›" (my open slots are green then).
 * The choice is saved to my account, so every device shows the same. A small dot after "Show"
 * says something is hidden. The boxes look like the old key: a color square, ✓ when ticked.
 */
import { useT } from "@/lib/i18n/client";
import Link from "next/link";
import { buttonClass } from "@/components/ui/button";
import { useEffect, useState, type CSSProperties } from "react";
import { APP_ROUTES } from "@/lib/app-routes";
import type { Person, ShowChoice } from "@/lib/calendar/types";

type Row = { key: string; label: string; color: string; mark: string; on: boolean; toggle: () => void };

/** Something is hidden that shows by default ("Just Mine" is off by default, so it doesn't count). */
export function hidesSomething(show: ShowChoice, partners: Person[]): boolean {
  const ids = partners.map((p) => p.id);
  return show.hideSolo || ids.some((id) => show.hiddenShared.includes(id) || show.hiddenWith.includes(id));
}

const toggled = (list: string[], id: string) => (list.includes(id) ? list.filter((x) => x !== id) : [...list, id]);

export function ShowPanel({
  partners,
  show,
  onChange,
  className,
  guard = {},
}: {
  partners: Person[];
  show: ShowChoice;
  onChange: (next: ShowChoice) => void;
  /** The button's look (the toolbar's buttons). */
  className: string;
  /** Offline (O1): the choice is saved to the account, so the button is off ("Needs internet"). */
  guard?: { disabled?: boolean; title?: string; "aria-label"?: string };
}) {
  const t = useT();
  const T = t.calendar;
  const [open, setOpen] = useState(false);
  const ids = partners.map((p) => p.id);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open]);

  const slotRows: Row[] = [
    ...partners.map((p) => ({
      key: `shared-${p.id}`,
      label: T.bothOpen(p.name),
      color: "var(--sd-bookable)",
      mark: "var(--sd-appt)",
      on: !show.hiddenShared.includes(p.id),
      toggle: () => onChange({ ...show, hiddenShared: toggled(show.hiddenShared, p.id) }),
    })),
    {
      key: "just-mine",
      label: T.justMine,
      color: "var(--sd-only-me)",
      mark: "var(--sd-appt)",
      on: show.showJustMine,
      toggle: () => onChange({ ...show, showJustMine: !show.showJustMine }),
    },
  ];
  const appointmentRows: Row[] = [
    ...partners.map((p) => ({
      key: `with-${p.id}`,
      label: T.withPartner(p.name),
      color: "var(--sd-appt)",
      mark: "var(--sd-appt-text)",
      on: !show.hiddenWith.includes(p.id),
      toggle: () => onChange({ ...show, hiddenWith: toggled(show.hiddenWith, p.id) }),
    })),
    {
      key: "solo",
      label: T.withoutPartner,
      color: "var(--sd-appt)",
      mark: "var(--sd-appt-text)",
      on: !show.hideSolo,
      toggle: () => onChange({ ...show, hideSolo: !show.hideSolo }),
    },
  ];

  return (
    <div className="relative self-start">
      <button
        type="button"
        className={`${className} flex items-center gap-1`}
        aria-expanded={open}
        aria-haspopup="true"
        onClick={() => setOpen(!open)}
        {...guard}
      >
        {T.show}
        {hidesSomething(show, partners) && (
          <span
            role="img"
            aria-label={T.someHidden}
            className="-ms-0.5 mb-2 h-1.5 w-1.5 rounded-full bg-accent"
          />
        )}
        <span aria-hidden className="text-xs">▾</span>
      </button>
      {open && (
        <>
          {/* Tapping anywhere else closes the panel (on a phone the page behind is dimmed). */}
          <button
            type="button"
            aria-label={t.common.close}
            tabIndex={-1}
            className="fixed inset-0 z-50 cursor-default bg-black/30 sm:bg-transparent"
            onClick={() => setOpen(false)}
          />
          <div
            role="group"
            aria-label={T.show}
            className="sd-sheet-bottom fixed inset-x-0 bottom-0 z-50 flex max-h-[80vh] flex-col gap-4 overflow-y-auto rounded-t-sheet bg-surface px-5 pt-4 text-body text-ink shadow-lg sm:absolute sm:inset-x-auto sm:start-0 sm:top-full sm:bottom-auto sm:mt-2 sm:w-64 sm:rounded-card sm:border-[0.5px] sm:border-separator sm:p-3 sm:text-subhead"
          >
            {partners.length > 0 && (
              <Group
                title={T.openSlots}
                rows={slotRows}
                onAll={() => onChange({ ...show, hiddenShared: [], showJustMine: true })}
                onClear={() => onChange({ ...show, hiddenShared: ids, showJustMine: false })}
              />
            )}
            <Group
              title={T.appointments}
              rows={appointmentRows}
              onAll={() => onChange({ ...show, hiddenWith: [], hideSolo: false })}
              onClear={() => onChange({ ...show, hiddenWith: ids, hideSolo: true })}
            />
            {partners.length === 0 && (
              <Link href={APP_ROUTES.accountPartnersAdd} className="py-1 text-accent">
                {T.addPartner}
              </Link>
            )}
            <button
              type="button"
              onClick={() => setOpen(false)}
              className={`${buttonClass("filled")} sm:hidden`}
            >
              {t.common.done}
            </button>
          </div>
        </>
      )}
    </div>
  );
}

function Group({ title, rows, onAll, onClear }: { title: string; rows: Row[]; onAll: () => void; onClear: () => void }) {
  const T = useT().calendar;
  return (
    <div className="flex flex-col gap-1">
      <div className="flex items-center justify-between gap-2">
        <span className="text-footnote font-semibold tracking-wide text-ink-2 uppercase">{title}</span>
        <span className="flex items-center gap-1 text-footnote text-accent">
          <button type="button" className="py-1 underline-offset-2 hover:underline" onClick={onAll}>{T.selectAll}</button>
          <span aria-hidden>·</span>
          <button type="button" className="py-1 underline-offset-2 hover:underline" onClick={onClear}>{T.clear}</button>
        </span>
      </div>
      {rows.map((r) => (
        <button
          key={r.key}
          type="button"
          role="checkbox"
          aria-checked={r.on}
          onClick={r.toggle}
          className="flex min-w-0 items-center gap-2 py-1.5 text-start sm:py-1"
        >
          <span style={{ ...SWATCH, background: r.color }} aria-hidden>
            {r.on && <span className="text-[10px] leading-none font-bold" style={{ color: r.mark }}>✓</span>}
          </span>
          <span className="truncate">{r.label}</span>
        </button>
      ))}
    </div>
  );
}

/** A color square (set right here, not in globals.css: the iPhone showed the key's squares blank otherwise). */
const SWATCH: CSSProperties = {
  display: "inline-flex",
  flex: "none",
  alignItems: "center",
  justifyContent: "center",
  width: 14,
  minWidth: 14,
  height: 14,
  borderRadius: 3,
};
