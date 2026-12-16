"use client";
/**
 * The Courses pop-ups: add or rename a course, add or edit a requirement,
 * log a procedure, and "are you sure?" for deleting.
 * Logging a procedure also works offline (O2): it waits on this device and is sent when back online.
 */
import { useEffect, useId, useState, type FormEvent, type ReactNode } from "react";
import { DateTime } from "luxon";
import { Button, Choice, Dialog } from "@/components/ui/dialog";
import { Field, FormError, RequiredMark, useFormCheck } from "@/components/ui/form";
import type { ActionResult, Role } from "@/lib/calendar/types";
import { countsAsLabel } from "@/lib/courses/progress";
import type { CoursesSettings, Requirement } from "@/lib/courses/types";
import { listPastTitles } from "@/server/calendar/actions";
import {
  addCourse,
  addRequirement,
  deleteRequirement,
  renameCourse,
  updateRequirement,
} from "@/server/courses/actions";
import { useNeedsInternet } from "@/components/offline/needs-internet";
import { useOutbox } from "@/components/offline/outbox";
import { SAVED_WILL_SEND } from "@/lib/form-messages";

/** Runs a server action with a busy flag and an error message. */
function useAction() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  async function run<T>(action: () => Promise<ActionResult<T>>, onOk: (data: T) => void) {
    setBusy(true);
    setError(undefined);
    try {
      const r = await action();
      if (r.ok) onOk(r.data);
      else setError(r.error);
    } catch {
      setError("Couldn't reach the server. Please try again.");
    } finally {
      setBusy(false);
    }
  }
  return { busy, error, run };
}

// ---------------------------------------------------------------------------
// Course name (add / rename)
// ---------------------------------------------------------------------------

export function CourseNameDialog({
  title,
  courseId,
  initialName = "",
  maxLength,
  onClose,
  onSaved,
}: {
  title: string;
  /** Rename this course; none = add a new one. */
  courseId?: string;
  initialName?: string;
  maxLength: number;
  onClose: () => void;
  onSaved: (id: string) => void;
}) {
  const { guard } = useNeedsInternet();
  const [name, setName] = useState(initialName);
  const { busy, error, run } = useAction();
  const check = useFormCheck();
  function submit(e: FormEvent) {
    e.preventDefault();
    if (courseId) run(() => renameCourse(courseId, name), () => onSaved(courseId));
    else run(() => addCourse(name), (id) => onSaved(id));
  }
  return (
    <Dialog title={title} onClose={onClose}>
      <form {...check.props} onSubmit={submit} className="flex flex-col gap-4">
        <Field
          label="Course name"
          value={name}
          onChange={(e) => setName(e.target.value)}
          maxLength={maxLength}
          required
          autoFocus
          autoComplete="off"
          placeholder="e.g. Operative Dentistry 4"
        />
        <FormError message={check.message ?? error} />
        <Button type="submit" variant="primary" {...guard(courseId ? "Save" : "Add Course", busy)}>{busy ? "…" : courseId ? "Save" : "Add Course"}</Button>
      </form>
    </Dialog>
  );
}

// ---------------------------------------------------------------------------
// Requirement (add / edit / delete)
// ---------------------------------------------------------------------------

export function RequirementDialog({
  courseId,
  requirement,
  loggedCount,
  knownProcedures,
  settings,
  onClose,
  onSaved,
}: {
  courseId: string;
  /** Edit this one; none = add a new one. */
  requirement?: Requirement;
  /** Procedures already logged for it (shown in the delete warning). */
  loggedCount: number;
  /** Procedures I already use (other requirements), offered as suggestions. */
  knownProcedures: string[];
  settings: CoursesSettings;
  onClose: () => void;
  onSaved: (message: string) => void;
}) {
  const { guard } = useNeedsInternet();
  const [procedure, setProcedure] = useState(requirement?.procedure ?? "");
  const [count, setCount] = useState(requirement ? String(requirement.requiredCount) : "");
  const [countsAs, setCountsAs] = useState<Requirement["countsAs"]>(requirement?.countsAs ?? "either");
  const [confirmDelete, setConfirmDelete] = useState(false);
  const { busy, error, run } = useAction();
  const check = useFormCheck();

  function submit(e: FormEvent) {
    e.preventDefault();
    const input = { procedure, requiredCount: Number(count), countsAs };
    if (requirement) run(() => updateRequirement(requirement.id, input), () => onSaved("Requirement saved."));
    else run(() => addRequirement(courseId, input), () => onSaved("Requirement added."));
  }

  if (confirmDelete && requirement) {
    return (
      <ConfirmDialog
        title="Delete Requirement?"
        confirmLabel="Delete requirement"
        onClose={() => setConfirmDelete(false)}
        action={() => deleteRequirement(requirement.id)}
        onDone={() => onSaved("Requirement deleted.")}
      >
        <p>
          <strong>{requirement.procedure}</strong>
          {loggedCount > 0
            ? ` and the ${loggedCount} ${loggedCount === 1 ? "procedure" : "procedures"} you logged for it will be deleted.`
            : " will be deleted."}{" "}
          This can&apos;t be undone.
        </p>
      </ConfirmDialog>
    );
  }

  return (
    <Dialog title={requirement ? "Edit Requirement" : "Add Requirement"} onClose={onClose}>
      <form {...check.props} onSubmit={submit} className="flex flex-col gap-4">
        <ProcedureField value={procedure} onChange={setProcedure} known={knownProcedures} maxLength={settings.procedureMaxLength} />
        <Field
          label="How many"
          type="number"
          inputMode="numeric"
          min={1}
          max={settings.maxRequiredCount}
          step={1}
          value={count}
          onChange={(e) => setCount(e.target.value)}
          required
        />
        <Choice
          label="Counts when I'm"
          value={countsAs}
          onChange={setCountsAs}
          options={[
            { value: "main", label: "Main" },
            { value: "assistant", label: "Assistant" },
            { value: "either", label: "Either" },
          ]}
        />
        <FormError message={check.message ?? error} />
        <Button type="submit" variant="primary" {...guard(requirement ? "Save" : "Add Requirement", busy)}>{busy ? "…" : requirement ? "Save" : "Add Requirement"}</Button>
        {requirement && (
          <Button variant="danger" onClick={() => setConfirmDelete(true)} {...guard("Delete requirement", busy)}>Delete requirement</Button>
        )}
      </form>
    </Dialog>
  );
}

/** The procedure name, with suggestions: my other requirements and procedures I booked on the calendar. */
function ProcedureField({
  value,
  onChange,
  known,
  maxLength,
}: {
  value: string;
  onChange: (v: string) => void;
  known: string[];
  maxLength: number;
}) {
  const listId = useId();
  const [booked, setBooked] = useState<string[]>([]);
  useEffect(() => {
    listPastTitles().then((r) => r.ok && setBooked(r.data), () => {}); // offline: no suggestions
  }, []);
  const suggestions = [...new Set([...known, ...booked])];
  return (
    <label className="flex flex-col gap-1 text-sm">
      <span className="font-medium">
        Procedure
        <RequiredMark />
      </span>
      <input
        value={value}
        onChange={(e) => onChange(e.target.value)}
        list={listId}
        maxLength={maxLength}
        required
        autoComplete="off"
        placeholder="e.g. Composite filling"
        className="rounded-lg border border-zinc-300 bg-white px-3 py-2 text-base dark:border-zinc-700 dark:bg-zinc-900"
      />
      <datalist id={listId}>
        {suggestions.map((s) => (
          <option key={s} value={s} />
        ))}
      </datalist>
    </label>
  );
}

// ---------------------------------------------------------------------------
// Log a procedure
// ---------------------------------------------------------------------------

export function LogDialog({
  requirement,
  settings,
  onClose,
  onSaved,
}: {
  requirement: Requirement;
  settings: CoursesSettings;
  onClose: () => void;
  /** `queued`: saved on this device only, sent when back online (no reload now). */
  onSaved: (message: string, queued?: boolean) => void;
}) {
  const { send } = useOutbox();
  const [date, setDate] = useState(settings.today);
  const [role, setRole] = useState<Role>(requirement.countsAs === "assistant" ? "assistant" : "main");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const check = useFormCheck();
  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(undefined);
    // The entry's id is made here, so sending it again (after a lost answer) never logs it twice.
    const day = DateTime.fromISO(date).setLocale(settings.formatLocale).toFormat("d LLL");
    let r: Awaited<ReturnType<typeof send<"logProcedure">>>;
    try {
      r = await send(
        { kind: "logProcedure", entryId: crypto.randomUUID(), requirementId: requirement.id, performedOn: date, asRole: role },
        `Log: ${requirement.procedure}, ${day}`,
      );
    } catch {
      r = { status: "failed", error: "Couldn't reach the server. Please try again." };
    }
    setBusy(false);
    if (r.status === "sent") onSaved(`Logged: ${requirement.procedure}.`);
    else if (r.status === "queued") onSaved(SAVED_WILL_SEND, true);
    else setError(r.error);
  }
  return (
    <Dialog title="Log Procedure" onClose={onClose}>
      <form {...check.props} onSubmit={submit} className="flex flex-col gap-4">
        <p className="text-sm">
          <span className="font-medium">{requirement.procedure}</span>
          <span className="text-zinc-600 dark:text-zinc-400"> · {countsAsLabel(requirement.countsAs)}</span>
        </p>
        <label className="flex flex-col gap-1 text-sm">
          <span className="font-medium">
            Date
            <RequiredMark />
          </span>
          <input
            type="date"
            value={date}
            max={settings.today}
            onChange={(e) => setDate(e.target.value)}
            required
            className="sd-datetime w-full min-w-0 rounded-lg border border-zinc-300 bg-white px-3 py-2 text-base dark:border-zinc-700 dark:bg-zinc-900"
          />
        </label>
        {requirement.countsAs === "either" && (
          <Choice
            label="I was"
            value={role}
            onChange={setRole}
            options={[
              { value: "main", label: "Main" },
              { value: "assistant", label: "Assistant" },
            ]}
          />
        )}
        <FormError message={check.message ?? error} />
        <Button type="submit" variant="primary" disabled={busy}>{busy ? "…" : "Log"}</Button>
      </form>
    </Dialog>
  );
}

// ---------------------------------------------------------------------------
// Are you sure?
// ---------------------------------------------------------------------------

export function ConfirmDialog({
  title,
  confirmLabel,
  children,
  action,
  onClose,
  onDone,
}: {
  title: string;
  confirmLabel: string;
  children: ReactNode;
  action: () => Promise<ActionResult>;
  onClose: () => void;
  onDone: () => void;
}) {
  const { guard } = useNeedsInternet();
  const { busy, error, run } = useAction();
  return (
    <Dialog title={title} onClose={onClose}>
      <div className="flex flex-col gap-4 text-sm">
        {children}
        <FormError message={error} />
        <div className="flex flex-col gap-2">
          <Button variant="danger" onClick={() => run(action, onDone)} {...guard(confirmLabel, busy)}>{busy ? "…" : confirmLabel}</Button>
          <Button onClick={onClose} disabled={busy}>Keep it</Button>
        </div>
      </div>
    </Dialog>
  );
}
