"use client";
/**
 * Apply a week template (M2-D): the template's name and rows, then From / To dates. Every week in
 * the range gets the template's slots; past, booked and already-open times are skipped and nothing
 * is removed (the server does it in one call, so partners get one notice each).
 * Afterwards the calendar reloads and says "7 slots added. 1 skipped (…)."
 */
import { useT } from "@/lib/i18n/client";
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
  "sd-datetime sd-own-icon sd-input min-w-0 !py-2 !pl-2 !pr-6 text-base";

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
  const t = useT();
  const { guard } = useNeedsInternet();
  const [from, setFrom] = useState(() => toLocalParts(new Date().toISOString(), settings.timeZone).date);
  const [to, setTo] = useState("");
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);

  async function apply() {
    const problem = checkApplyRange(from, to, settings.schedule.maxApplyDays, t);
    if (problem) return setError(problem);
    setBusy(true);
    setError(undefined);
    const r = await applyTemplate({ templateId: template.id, from, to });
    setBusy(false);
    if (!r.ok) return setError(r.error);
    onApplied(applyResultText(r.data, t));
  }

  const field = (label: string, value: string, set: (v: string) => void, isTo: boolean) => (
    <label className="flex min-w-0 flex-1 flex-col gap-1.5">
      <span className="text-footnote font-medium text-ink-2">{label}<RequiredMark /></span>
      <span className="relative">
        <input
          type="date"
          value={value}
          min={isTo ? from || undefined : undefined}
          required
          onChange={(e) => {
            set(e.target.value);
            setError(undefined);
          }}
          className={box}
        />
        <span className="pointer-events-none absolute inset-y-0 right-2 flex items-center text-ink-2">
          <CalendarIcon size={14} />
        </span>
      </span>
    </label>
  );

  return (
    <Dialog title={t.schedule.applyTitle} onClose={onClose}>
      <div className="flex flex-col gap-6">
        <div className="flex flex-col gap-1 text-sm">
          <p className="font-medium break-words">{template.name}</p>
          <p className="text-ink-2">{rowsSummary(template.rows, settings.formatLocale, settings.weekStart)}</p>
        </div>
        <div className="flex flex-col gap-2">
          <div className="flex gap-2" dir="ltr">
            {field(t.booking.from, from, setFrom, false)}
            {field(t.booking.to, to, setTo, true)}
          </div>
          <p className="text-footnote text-ink-2">
            {t.schedule.applyText}
          </p>
        </div>
        <div className="flex flex-col gap-2">
          <FormError message={error} />
          <Button variant="filled" onClick={apply} {...guard(t.schedule.apply, busy)}>{t.schedule.apply}</Button>
          <Button variant="plain" onClick={onClose}>{t.common.cancel}</Button>
          <NeedsInternetNote />
        </div>
      </div>
    </Dialog>
  );
}
