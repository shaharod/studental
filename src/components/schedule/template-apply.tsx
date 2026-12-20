"use client";
/**
 * Apply a week template (M2-D): the template's name and rows, then From / To dates. Every week in
 * the range gets the template's slots; past, booked and already-open times are skipped and nothing
 * is removed (the server does it in one call, so partners get one notice each).
 * Afterwards the calendar reloads and says "7 slots added. 1 skipped (…)."
 */
import { useState } from "react";
import { Button, Dialog } from "@/components/ui/dialog";
import { FormError, RequiredMark } from "@/components/ui/form";
import { CalendarIcon } from "@/components/ui/icons";
import { NeedsInternetNote, useNeedsInternet } from "@/components/offline/needs-internet";
import type { CalendarSettings } from "@/lib/calendar/types";
import { toLocalParts } from "@/lib/calendar/time";
import { applyResultText, checkApplyRange, rowsSummary } from "@/lib/schedule/template-rows";
import type { WeekTemplate } from "@/lib/schedule/types";
import { applyTemplate } from "@/server/schedule/actions";

const box =
  "sd-datetime sd-own-icon w-full min-w-0 rounded-lg border border-zinc-300 bg-white py-2 pl-2 pr-6 text-base dark:border-zinc-700 dark:bg-zinc-900";

export function TemplateApply({
  settings,
  template,
  onClose,
  onApplied,
}: {
  settings: CalendarSettings;
  template: WeekTemplate;
  onClose: () => void;
  /** Done: the result line (the calendar reloads, then shows it). */
  onApplied: (message: string) => void;
}) {
  const { guard } = useNeedsInternet();
  const [from, setFrom] = useState(() => toLocalParts(new Date().toISOString(), settings.timeZone).date);
  const [to, setTo] = useState("");
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);

  async function apply() {
    const problem = checkApplyRange(from, to, settings.schedule.maxApplyDays);
    if (problem) return setError(problem);
    setBusy(true);
    setError(undefined);
    const r = await applyTemplate({ templateId: template.id, from, to });
    setBusy(false);
    if (!r.ok) return setError(r.error);
    onApplied(applyResultText(r.data));
  }

  const field = (label: string, value: string, set: (v: string) => void) => (
    <label className="flex min-w-0 flex-1 flex-col gap-1 text-sm">
      <span className="font-medium">{label}<RequiredMark /></span>
      <span className="relative">
        <input
          type="date"
          value={value}
          min={label === "To" ? from || undefined : undefined}
          required
          onChange={(e) => {
            set(e.target.value);
            setError(undefined);
          }}
          className={box}
        />
        <span className="pointer-events-none absolute inset-y-0 right-2 flex items-center text-zinc-900 dark:text-zinc-100">
          <CalendarIcon size={14} />
        </span>
      </span>
    </label>
  );

  return (
    <Dialog title="Apply Template" onClose={onClose}>
      <div className="flex flex-col gap-6">
        <div className="flex flex-col gap-1 text-sm">
          <p className="font-medium break-words">{template.name}</p>
          <p className="text-zinc-600 dark:text-zinc-400">{rowsSummary(template.rows, settings.formatLocale, settings.weekStart)}</p>
        </div>
        <div className="flex flex-col gap-2">
          <div className="flex gap-2" dir="ltr">
            {field("From", from, setFrom)}
            {field("To", to, setTo)}
          </div>
          <p className="text-xs text-zinc-600 dark:text-zinc-400">
            Every week in these dates gets the template&apos;s open slots. Past, booked and already open times are
            skipped; nothing is removed.
          </p>
        </div>
        <div className="flex flex-col gap-2">
          <FormError message={error} />
          <Button variant="primary" onClick={apply} {...guard("Apply", busy)}>Apply</Button>
          <Button onClick={onClose}>Cancel</Button>
          <NeedsInternetNote />
        </div>
      </div>
    </Dialog>
  );
}
