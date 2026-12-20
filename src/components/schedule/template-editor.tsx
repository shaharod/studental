"use client";
/**
 * New Template / Edit Template (M2-D): a name, then rows *weekday · From–To · Visible To*.
 *  - Add Row (up to schedule.maxTemplateRows) copies the last row's times onto the next working day.
 *  - A red trash can per row removes it.
 *  - Rows are kept sorted by weekday, then time: after a weekday change, or when a time box is left
 *    (not while typing, so a row doesn't jump away under the finger).
 *  - Save checks first (checkTemplate): name and times filled, To after From, no two rows
 *    overlapping on the same weekday.
 * Visible To per row is the same field as on a single slot (hidden when I have no partners).
 */
import { useState } from "react";
import { Button, Dialog } from "@/components/ui/dialog";
import { FormError, RequiredMark } from "@/components/ui/form";
import { ClockIcon, TrashIcon } from "@/components/ui/icons";
import { NeedsInternetNote, useNeedsInternet } from "@/components/offline/needs-internet";
import { VisibleToField } from "@/components/calendar/visible-to-field";
import type { CalendarSettings, Person } from "@/lib/calendar/types";
import { addMinutes, fromLocalParts, toLocalParts } from "@/lib/calendar/time";
import { checkTemplate, sortRows, weekdayName, weekdaysFrom, type DraftRow } from "@/lib/schedule/template-rows";
import type { WeekTemplate } from "@/lib/schedule/types";
import { saveTemplate } from "@/server/schedule/actions";

const box = "w-full min-w-0 rounded-lg border border-zinc-300 bg-white py-2 text-base dark:border-zinc-700 dark:bg-zinc-900";

/** A row key for React (rows have no id of their own). */
let lastKey = 0;
const keyed = (r: Omit<DraftRow, "key">): DraftRow => ({ ...r, key: String(++lastKey) });

export function TemplateEditor({
  settings,
  partners,
  template,
  onClose,
  onSaved,
}: {
  settings: CalendarSettings;
  partners: Person[];
  /** null = New Template. */
  template: WeekTemplate | null;
  onClose: () => void;
  onSaved: (message: string) => void;
}) {
  const { guard } = useNeedsInternet();
  const limits = settings.schedule;
  const [name, setName] = useState(template?.name ?? "");
  const [rows, setRows] = useState<DraftRow[]>(() => sortRows((template?.rows ?? []).map(keyed), settings.weekStart));
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);
  const days = weekdaysFrom(settings.weekStart);

  const change = (key: string, part: Partial<DraftRow>, resort = false) => {
    setError(undefined);
    setRows((list) => {
      const next = list.map((r) => (r.key === key ? { ...r, ...part } : r));
      return resort ? sortRows(next, settings.weekStart) : next;
    });
  };
  const resort = () => setRows((list) => sortRows(list, settings.weekStart));

  function addRow() {
    setError(undefined);
    const last = rows[rows.length - 1];
    const working = days.filter((d) => settings.workingDays.includes(d));
    if (last) {
      // The next working day after the last row's day (or the next day when none is left).
      const pos = days.indexOf(last.weekday);
      const weekday = working.find((d) => days.indexOf(d) > pos) ?? days[(pos + 1) % 7];
      return setRows((list) => sortRows([...list, keyed({ ...last, weekday })], settings.weekStart));
    }
    // The first row: the first working day, at the hour the calendar opens, as long as a new slot.
    const day = "2000-01-02"; // any date: only the times are used
    const from = fromLocalParts(day, settings.openAt, settings.timeZone);
    const to = from ? toLocalParts(addMinutes(from, settings.newItemDurationMin), settings.timeZone).time : "";
    setRows([keyed({ weekday: working[0] ?? days[0], from: settings.openAt, to, visibleTo: null })]);
  }

  async function save() {
    const problem = checkTemplate(name, rows, limits, settings.formatLocale);
    if (problem) return setError(problem);
    setBusy(true);
    setError(undefined);
    const r = await saveTemplate({
      id: template?.id ?? null,
      name: name.trim(),
      rows: sortRows(rows, settings.weekStart).map(({ weekday, from, to, visibleTo }) => ({ weekday, from, to, visibleTo })),
    });
    setBusy(false);
    if (!r.ok) return setError(r.error);
    onSaved(template ? "Template saved." : `${name.trim()} saved.`);
  }

  const full = rows.length >= limits.maxTemplateRows;
  return (
    <Dialog title={template ? "Edit Template" : "New Template"} onClose={onClose}>
      <div className="flex flex-col gap-6">
        <label className="flex flex-col gap-1 text-sm">
          <span className="font-medium">Name<RequiredMark /></span>
          <input
            value={name}
            onChange={(e) => {
              setName(e.target.value);
              setError(undefined);
            }}
            required
            maxLength={limits.templateNameMaxLength}
            placeholder="Semester A"
            className={`${box} px-3`}
          />
        </label>

        <div className="flex flex-col gap-3">
          <h3 className="text-sm font-medium">Open Slots Each Week</h3>
          {rows.length === 0 && <p className="text-sm text-zinc-600 dark:text-zinc-400">No rows yet. Add one for each open slot of the week.</p>}
          <ul className="flex flex-col gap-3">
            {rows.map((r, i) => {
              const label = `Row ${i + 1}`;
              return (
                <li key={r.key} aria-label={label} className="flex flex-col gap-3 rounded-xl border border-zinc-200 p-3 dark:border-zinc-700">
                  <div className="grid grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)_minmax(0,1fr)_auto] items-end gap-2 text-sm" dir="ltr">
                    <label className="flex min-w-0 flex-col gap-1">
                      <span className="font-medium">Day</span>
                      <select
                        value={r.weekday}
                        onChange={(e) => change(r.key, { weekday: Number(e.target.value) }, true)}
                        className={`${box} px-2`}
                      >
                        {days.map((d) => (
                          <option key={d} value={d}>{weekdayName(d, settings.formatLocale)}</option>
                        ))}
                      </select>
                    </label>
                    <TimeBox label="From" value={r.from} stepMin={settings.gridMin} onChange={(v) => change(r.key, { from: v })} onLeave={resort} />
                    <TimeBox label="To" value={r.to} stepMin={settings.gridMin} onChange={(v) => change(r.key, { to: v })} onLeave={resort} />
                    <button
                      type="button"
                      aria-label={`Delete ${label}`}
                      title="Delete row"
                      onClick={() => {
                        setError(undefined);
                        setRows((list) => list.filter((x) => x.key !== r.key));
                      }}
                      className="-me-1 flex h-10 w-10 items-center justify-center rounded-md text-red-600 hover:bg-red-50 hover:text-red-700 dark:text-red-400 dark:hover:bg-red-950"
                    >
                      <TrashIcon />
                    </button>
                  </div>
                  <VisibleToField partners={partners} value={r.visibleTo} onChange={(v) => change(r.key, { visibleTo: v })} />
                </li>
              );
            })}
          </ul>
          <Button size="small" onClick={addRow} disabled={full}>Add Row</Button>
          {full && <p className="text-xs text-zinc-600 dark:text-zinc-400">A template can have at most {limits.maxTemplateRows} rows.</p>}
        </div>

        <div className="flex flex-col gap-2">
          <FormError message={error} />
          <Button variant="primary" onClick={save} {...guard("Save", busy)}>Save</Button>
          <Button onClick={onClose}>Cancel</Button>
          <NeedsInternetNote />
        </div>
      </div>
    </Dialog>
  );
}

/** One time box, like the slot dialog's (our own clock drawn over the browser's sign). */
function TimeBox({ label, value, stepMin, onChange, onLeave }: {
  label: string;
  value: string;
  stepMin: number;
  onChange: (v: string) => void;
  onLeave: () => void;
}) {
  return (
    <label className="flex min-w-0 flex-col gap-1">
      <span className="font-medium">{label}<RequiredMark /></span>
      <span className="relative">
        <input
          type="time"
          step={stepMin * 60}
          value={value}
          required
          onChange={(e) => onChange(e.target.value)}
          onBlur={onLeave}
          className={`sd-datetime sd-own-icon ${box} pl-2 pr-6`}
        />
        <span className="pointer-events-none absolute inset-y-0 right-2 flex items-center text-zinc-900 dark:text-zinc-100">
          <ClockIcon size={14} />
        </span>
      </span>
    </label>
  );
}
