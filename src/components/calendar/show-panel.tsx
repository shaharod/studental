"use client";
/**
 * The calendar's filter button ("Show") and its drop-down, the same on phones and computers (redesign 2):
 *
 *   OPEN SLOTS        Select All · Clear
 *     [■] Both open: Lexie      (times Lexie and I are both open)
 *     [ ] Just Mine            (my open slots no partner shares; off by default)
 *   APPOINTMENTS      Select All · Clear
 *     [■] With Lexie
 *     [■] Without a Partner
 *
 * With no partners: only "Without a Partner" and "Add a Partner ›".
 * The choice is saved to my account, so every device shows the same. A small dot on the button
 * says something is hidden. Each box has the calendar's own color, with ✓ when ticked.
 */
import { useT } from "@/lib/i18n/client";
import Link from "next/link";
import { ROW_PRESS } from "@/components/ui/button";
import { Icon } from "@/components/ui/icons";
import { MenuButton } from "@/components/ui/menu";
import { APP_ROUTES } from "@/lib/app-routes";
import type { Person, ShowChoice } from "@/lib/calendar/types";

type Row = { key: string; label: string; color: string; edge: string; on: boolean; toggle: () => void };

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
  disabled,
}: {
  partners: Person[];
  show: ShowChoice;
  onChange: (next: ShowChoice) => void;
  /** Offline (O1): the choice is saved to the account, so the button is off ("Needs internet"). */
  disabled: boolean;
}) {
  const t = useT();
  const T = t.calendar;
  const ids = partners.map((p) => p.id);

  const slotRows: Row[] = [
    ...partners.map((p) => ({
      key: `shared-${p.id}`,
      label: T.bothOpen(p.name),
      color: "var(--sd-bookable)",
      edge: "var(--sd-bookable-edge)",
      on: !show.hiddenShared.includes(p.id),
      toggle: () => onChange({ ...show, hiddenShared: toggled(show.hiddenShared, p.id) }),
    })),
    {
      key: "just-mine",
      label: T.justMine,
      color: "var(--sd-only-me)",
      edge: "var(--sd-separator)",
      on: show.showJustMine,
      toggle: () => onChange({ ...show, showJustMine: !show.showJustMine }),
    },
  ];
  const appointmentRows: Row[] = [
    ...partners.map((p) => ({
      key: `with-${p.id}`,
      label: T.withPartner(p.name),
      color: "var(--sd-accent-tint)",
      edge: "var(--sd-appt)",
      on: !show.hiddenWith.includes(p.id),
      toggle: () => onChange({ ...show, hiddenWith: toggled(show.hiddenWith, p.id) }),
    })),
    {
      key: "solo",
      label: T.withoutPartner,
      color: "var(--sd-accent-tint)",
      edge: "var(--sd-appt)",
      on: !show.hideSolo,
      toggle: () => onChange({ ...show, hideSolo: !show.hideSolo }),
    },
  ];

  return (
    <div className="relative flex">
      <MenuButton label={disabled ? t.offline.needsInternetFor(T.show) : T.show} icon="filter" kind="panel" width="w-72.5" disabled={disabled}>
        {() => (
          <div role="group" aria-label={T.show} className="pb-1">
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
              <Link href={APP_ROUTES.accountPartnersAdd} className="flex min-h-11 items-center border-t-[0.5px] border-separator px-3.5 text-subhead text-link">
                {T.addPartner}
              </Link>
            )}
          </div>
        )}
      </MenuButton>
      {hidesSomething(show, partners) && (
        <span
          role="img"
          aria-label={T.someHidden}
          className="pointer-events-none absolute end-0 top-0 h-2.5 w-2.5 rounded-full border-2 border-surface bg-accent"
        />
      )}
    </div>
  );
}

function Group({ title, rows, onAll, onClear }: { title: string; rows: Row[]; onAll: () => void; onClear: () => void }) {
  const T = useT().calendar;
  return (
    <>
      <div className="flex items-center justify-between gap-2 px-3.5 pt-3 pb-1">
        <span className="text-caption font-semibold tracking-wide text-ink-2 uppercase">{title}</span>
        <span className="flex items-center gap-1 text-footnote text-link">
          <button type="button" className="py-1 underline-offset-2 hover:underline" onClick={onAll}>{T.selectAll}</button>
          <span aria-hidden>·</span>
          <button type="button" className="py-1 underline-offset-2 hover:underline" onClick={onClear}>{T.clear}</button>
        </span>
      </div>
      <div>
      {rows.map((r) => (
        <button
          key={r.key}
          type="button"
          role="checkbox"
          aria-checked={r.on}
          onClick={r.toggle}
          className={`${ROW_PRESS} flex min-h-11 w-full items-center gap-3 border-separator px-3.5 text-start text-subhead text-ink not-last:border-b-[0.5px]`}
        >
          <span
            aria-hidden
            className="flex h-5.5 w-5.5 shrink-0 items-center justify-center rounded-md border-[1.5px]"
            style={{ background: r.color, borderColor: r.edge }}
          >
            {r.on && <Icon name="check" size={14} weight={2.8} />}
          </span>
          <span className="sd-press-text sd-press-start min-w-0 flex-1 truncate">{r.label}</span>
        </button>
      ))}
      </div>
    </>
  );
}
