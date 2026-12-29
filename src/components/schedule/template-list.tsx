"use client";
/**
 * Templates (M2-D), opened from Edit Free Time: my week templates by name, each with a pencil
 * (edit), a red trash can (delete, asks first; slots it filled in stay) and Apply. New Template at
 * the bottom. This component also moves between the list, the editor and the Apply dialog: one
 * window at a time; closing the editor or Apply comes back to the list.
 */
import { useT } from "@/lib/i18n/client";
import { useCallback, useEffect, useState } from "react";
import { Button, Dialog } from "@/components/ui/dialog";
import { FormError } from "@/components/ui/form";
import { PencilIcon, TrashIcon } from "@/components/ui/icons";
import { NeedsInternetNote, useNeedsInternet } from "@/components/offline/needs-internet";
import type { CalendarSettings, Person } from "@/lib/calendar/types";
import { rowsSummary } from "@/lib/schedule/template-rows";
import type { WeekTemplate } from "@/lib/schedule/types";
import { deleteTemplate, listTemplates } from "@/server/schedule/actions";
import { TemplateApply } from "./template-apply";
import { TemplateEditor } from "./template-editor";

type Step =
  | { kind: "list" }
  | { kind: "edit"; template: WeekTemplate | null }
  | { kind: "apply"; template: WeekTemplate }
  | { kind: "delete"; template: WeekTemplate };

const iconBtn = "flex h-10 w-10 items-center justify-center rounded-full disabled:opacity-50";

export function TemplatesDialog({
  settings,
  partners,
  onClose,
  onApplied,
}: {
  settings: CalendarSettings;
  partners: Person[];
  onClose: () => void;
  /** A template was applied: close everything, reload the calendar, show this line. */
  onApplied: (message: string) => void;
}) {
  const t = useT();
  const { guard } = useNeedsInternet();
  const [templates, setTemplates] = useState<WeekTemplate[] | null>(null);
  const [error, setError] = useState<string>();
  const [message, setMessage] = useState<string>();
  const [step, setStep] = useState<Step>({ kind: "list" });

  const load = useCallback(async () => {
    const r = await listTemplates();
    if (r.ok) {
      setTemplates(r.data);
      setError(undefined);
    } else setError(r.error);
  }, []);
  useEffect(() => {
    // Loading on open is the point of this effect (the list lives on the server).
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load();
  }, [load]);

  const back = (text?: string) => {
    setStep({ kind: "list" });
    setMessage(text);
    if (text) void load();
  };

  if (step.kind === "edit") {
    return <TemplateEditor settings={settings} partners={partners} template={step.template} onClose={() => back()} onSaved={back} />;
  }
  if (step.kind === "apply") {
    return <TemplateApply settings={settings} template={step.template} onClose={() => back()} onApplied={onApplied} />;
  }
  if (step.kind === "delete") {
    return <DeleteTemplate template={step.template} onClose={() => back()} onDone={() => back(t.schedule.deleted(step.template.name))} />;
  }

  const full = (templates?.length ?? 0) >= settings.schedule.maxTemplates;
  return (
    <Dialog title={t.schedule.templates} onClose={onClose}>
      <div className="flex flex-col gap-4">
        {message && <p role="status" className="text-subhead text-ink-2">{message}</p>}
        {templates === null && !error && <p className="text-subhead text-ink-2">{t.common.loading}</p>}
        {templates?.length === 0 && (
          <p className="text-subhead text-ink-2">
            {t.schedule.emptyText}
          </p>
        )}
        {templates && templates.length > 0 && (
          <ul className="flex flex-col">
            {templates.map((tpl) => (
              <li
                key={tpl.id}
                aria-label={tpl.name}
                className="relative flex items-center gap-2 py-2.5 text-sm after:absolute after:inset-x-0 after:bottom-0 after:h-[0.5px] after:bg-separator last:after:hidden"
              >
                <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                  <span className="font-medium break-words">{tpl.name}</span>
                  <span className="text-ink-2">{rowsSummary(tpl.rows, settings.formatLocale, settings.weekStart)}</span>
                </span>
                <button
                  type="button"
                  aria-label={t.schedule.editNamed(tpl.name)}
                  title={t.common.edit}
                  onClick={() => setStep({ kind: "edit", template: tpl })}
                  {...guard(t.schedule.editNamed(tpl.name))}
                  className={`${iconBtn} text-accent hover:bg-fill/60`}
                >
                  <PencilIcon />
                </button>
                <button
                  type="button"
                  aria-label={t.schedule.deleteNamed(tpl.name)}
                  title={t.common.delete}
                  onClick={() => setStep({ kind: "delete", template: tpl })}
                  {...guard(t.schedule.deleteNamed(tpl.name))}
                  className={`${iconBtn} text-danger hover:bg-fill/60`}
                >
                  <TrashIcon />
                </button>
                <Button variant="tinted" size="small" className="self-center" onClick={() => setStep({ kind: "apply", template: tpl })} {...guard(t.schedule.apply)}>
                  {t.schedule.apply}
                </Button>
              </li>
            ))}
          </ul>
        )}
        <FormError message={error} />
        <div className="flex flex-col gap-2">
          <Button variant="filled" onClick={() => setStep({ kind: "edit", template: null })} {...guard(t.schedule.newTemplate, full || templates === null)}>
            {t.schedule.newTemplate}
          </Button>
          {full && <p className="text-footnote text-ink-2">{t.schedule.maxTemplates(settings.schedule.maxTemplates)}</p>}
          <NeedsInternetNote />
        </div>
      </div>
    </Dialog>
  );
}

function DeleteTemplate({ template, onClose, onDone }: { template: WeekTemplate; onClose: () => void; onDone: () => void }) {
  const t = useT();
  const { guard } = useNeedsInternet();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  return (
    <Dialog title={t.schedule.deleteTitle} onClose={onClose} narrow>
      <div className="flex flex-col gap-4 text-sm">
        <p className="break-words">{t.schedule.deleteBody(template.name)}</p>
        <FormError message={error} />
        <div className="flex gap-2">
          <Button
            variant="destructive"
            className="flex-1"
            {...guard(t.common.delete, busy)}
            onClick={async () => {
              setBusy(true);
              const r = await deleteTemplate(template.id);
              setBusy(false);
              if (!r.ok) return setError(r.error);
              onDone();
            }}
          >
            {t.common.delete}
          </Button>
          <Button variant="plain" className="flex-1" onClick={onClose}>{t.common.cancel}</Button>
        </div>
      </div>
    </Dialog>
  );
}
