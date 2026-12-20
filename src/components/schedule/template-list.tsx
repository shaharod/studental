"use client";
/**
 * Templates (M2-D), opened from Edit Free Time: my week templates by name, each with a pencil
 * (edit), a red trash can (delete, asks first; slots it filled in stay) and Apply. New Template at
 * the bottom. This component also moves between the list, the editor and the Apply dialog: one
 * window at a time; closing the editor or Apply comes back to the list.
 */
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

const iconBtn = "flex h-10 w-10 items-center justify-center rounded-md disabled:opacity-50";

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
    return <DeleteTemplate template={step.template} onClose={() => back()} onDone={() => back(`${step.template.name} deleted.`)} />;
  }

  const full = (templates?.length ?? 0) >= settings.schedule.maxTemplates;
  return (
    <Dialog title="Templates" onClose={onClose}>
      <div className="flex flex-col gap-4">
        {message && <p role="status" className="text-sm text-green-800 dark:text-green-300">{message}</p>}
        {templates === null && !error && <p className="text-sm text-zinc-500 dark:text-zinc-400">Loading…</p>}
        {templates?.length === 0 && (
          <p className="text-sm text-zinc-600 dark:text-zinc-400">
            A template is a week of open slots (e.g. &quot;Semester A&quot;). Apply it to a range of dates to open
            the same slots every week.
          </p>
        )}
        {templates && templates.length > 0 && (
          <ul className="flex flex-col">
            {templates.map((t) => (
              <li
                key={t.id}
                aria-label={t.name}
                className="relative flex items-center gap-2 py-2.5 text-sm after:absolute after:inset-x-0 after:bottom-0 after:h-px after:bg-zinc-300/70 last:after:hidden dark:after:bg-zinc-700"
              >
                <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                  <span className="font-medium break-words">{t.name}</span>
                  <span className="text-zinc-600 dark:text-zinc-400">{rowsSummary(t.rows, settings.formatLocale, settings.weekStart)}</span>
                </span>
                <button
                  type="button"
                  aria-label={`Edit ${t.name}`}
                  title="Edit"
                  onClick={() => setStep({ kind: "edit", template: t })}
                  {...guard(`Edit ${t.name}`)}
                  className={`${iconBtn} text-zinc-700 hover:bg-zinc-100 dark:text-zinc-300 dark:hover:bg-zinc-800`}
                >
                  <PencilIcon />
                </button>
                <button
                  type="button"
                  aria-label={`Delete ${t.name}`}
                  title="Delete"
                  onClick={() => setStep({ kind: "delete", template: t })}
                  {...guard(`Delete ${t.name}`)}
                  className={`${iconBtn} text-red-600 hover:bg-red-50 hover:text-red-700 dark:text-red-400 dark:hover:bg-red-950`}
                >
                  <TrashIcon />
                </button>
                <Button size="small" className="self-center" onClick={() => setStep({ kind: "apply", template: t })} {...guard("Apply")}>
                  Apply
                </Button>
              </li>
            ))}
          </ul>
        )}
        <FormError message={error} />
        <div className="flex flex-col gap-2">
          <Button variant="primary" onClick={() => setStep({ kind: "edit", template: null })} {...guard("New Template", full || templates === null)}>
            New Template
          </Button>
          {full && <p className="text-xs text-zinc-600 dark:text-zinc-400">You can keep at most {settings.schedule.maxTemplates} templates.</p>}
          <NeedsInternetNote />
        </div>
      </div>
    </Dialog>
  );
}

function DeleteTemplate({ template, onClose, onDone }: { template: WeekTemplate; onClose: () => void; onDone: () => void }) {
  const { guard } = useNeedsInternet();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  return (
    <Dialog title="Delete Template?" onClose={onClose} narrow>
      <div className="flex flex-col gap-4 text-sm">
        <p className="break-words">Delete {template.name}? Slots it already filled in stay.</p>
        <FormError message={error} />
        <div className="flex gap-2">
          <Button
            variant="danger"
            className="flex-1"
            {...guard("Delete", busy)}
            onClick={async () => {
              setBusy(true);
              const r = await deleteTemplate(template.id);
              setBusy(false);
              if (!r.ok) return setError(r.error);
              onDone();
            }}
          >
            Delete
          </Button>
          <Button className="flex-1" onClick={onClose}>Cancel</Button>
        </div>
      </div>
    </Dialog>
  );
}
