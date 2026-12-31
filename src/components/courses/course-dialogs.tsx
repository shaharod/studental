"use client";
/**
 * The Courses pop-ups: add or rename a course, add or edit a requirement,
 * log a procedure, and "are you sure?" for deleting.
 * Each is the app's window: × | title | ✓ (and a red trash can when editing).
 * Logging a procedure also works offline (O2): it waits on this device and is sent when back online.
 */
import { useT } from "@/lib/i18n/client";
import { useEffect, useId, useState, type FormEvent, type ReactNode } from "react";
import { formatDate } from "@/lib/i18n/format";
import { Button } from "@/components/ui/button";
import { FieldGroup, FieldRow } from "@/components/ui/field-row";
import { useDeviceKey } from "@/components/devices/device-key";
import { FormError, useFormCheck } from "@/components/ui/form";
import { Icon } from "@/components/ui/icons";
import { Segmented } from "@/components/ui/segmented";
import { Window } from "@/components/ui/window";
import type { ActionResult, Role } from "@/lib/calendar/types";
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

/** Runs a server action with a busy flag and an error message. */
function useAction() {
  const t = useT();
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
      setError(t.common.serverUnreachable);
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
  const t = useT();
  const { guard } = useNeedsInternet();
  const [name, setName] = useState(initialName);
  const { busy, error, run } = useAction();
  const check = useFormCheck();
  function submit(e: FormEvent) {
    e.preventDefault();
    if (courseId) run(() => renameCourse(courseId, name), () => onSaved(courseId));
    else run(() => addCourse(name), (id) => onSaved(id));
  }
  const formId = useId();
  const save = guard(courseId ? t.common.save : t.courses.addCourseTitle, busy);
  return (
    <Window title={title} onClose={onClose} done={{ label: save["aria-label"] ?? (courseId ? t.common.save : t.courses.addCourseTitle), form: formId, disabled: save.disabled }}>
      <form id={formId} {...check.props} onSubmit={submit} className="flex flex-col gap-4">
        <FieldGroup>
          <FieldRow icon="cap" label={t.courses.courseName}>
            <input
              aria-label={t.courses.courseName}
              value={name}
              onChange={(e) => setName(e.target.value)}
              maxLength={maxLength}
              required
              autoFocus
              autoComplete="off"
              placeholder={t.courses.courseNamePlaceholder}
              className="sd-plain-input h-11"
            />
          </FieldRow>
        </FieldGroup>
        <FormError message={check.message ?? error} />
      </form>
    </Window>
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
  const t = useT();
  const { guard } = useNeedsInternet();
  const { namesOn } = useDeviceKey();
  const [procedure, setProcedure] = useState(requirement?.procedure ?? "");
  const [count, setCount] = useState(requirement ? String(requirement.requiredCount) : "");
  const [countsAs, setCountsAs] = useState<Requirement["countsAs"]>(requirement?.countsAs ?? "either");
  const [confirmDelete, setConfirmDelete] = useState(false);
  const { busy, error, run } = useAction();
  const check = useFormCheck();
  const formId = useId();

  function submit(e: FormEvent) {
    e.preventDefault();
    const input = { procedure, requiredCount: Number(count), countsAs };
    if (requirement) run(() => updateRequirement(requirement.id, input), () => onSaved(t.courses.requirementSaved));
    else run(() => addRequirement(courseId, input), () => onSaved(t.courses.requirementAdded));
  }

  if (confirmDelete && requirement) {
    return (
      <ConfirmDialog
        title={t.courses.deleteRequirementTitle}
        confirmLabel={t.courses.deleteRequirement}
        onClose={() => setConfirmDelete(false)}
        action={() => deleteRequirement(requirement.id)}
        onDone={() => onSaved(t.courses.requirementDeleted)}
      >
        <p>
          <strong>{requirement.procedure}</strong>
          {t.courses.deleteRequirementBody(loggedCount)} {t.courses.cantUndo}
        </p>
      </ConfirmDialog>
    );
  }

  const saveLabel = requirement ? t.common.save : t.courses.addRequirement;
  const save = guard(saveLabel, busy);
  const remove = guard(t.courses.deleteRequirement, busy);
  /** − and +: one step, kept between 1 and the most allowed. */
  const step = (by: number) => setCount(String(Math.min(settings.maxRequiredCount, Math.max(1, (Number(count) || 0) + by))));
  return (
    <Window
      title={requirement ? t.courses.editRequirement : t.courses.addRequirement}
      onClose={onClose}
      done={{ label: save["aria-label"] ?? saveLabel, form: formId, disabled: save.disabled }}
      remove={requirement && { label: remove["aria-label"] ?? t.courses.deleteRequirement, onClick: () => setConfirmDelete(true), disabled: remove.disabled }}
    >
      <form id={formId} {...check.props} onSubmit={submit} className="flex flex-col gap-5.5">
        <FieldGroup note={namesOn ? undefined : t.patients.noDetails}>
          <ProcedureField value={procedure} onChange={setProcedure} known={knownProcedures} maxLength={settings.procedureMaxLength} />
          <FieldRow icon="number" label={t.courses.howMany}>
            <span aria-hidden className="flex-1 text-body text-ink">{t.courses.howMany}</span>
            <div className="flex items-center gap-1 rounded-[9px] bg-fill p-0.5">
              <StepButton label={t.courses.oneLess} icon="minus" onClick={() => step(-1)} disabled={Number(count) <= 1} />
              <input
                aria-label={t.courses.howMany}
                type="number"
                inputMode="numeric"
                min={1}
                max={settings.maxRequiredCount}
                step={1}
                value={count}
                onChange={(e) => setCount(e.target.value)}
                required
                className="sd-no-spin h-8 w-10 rounded-[7px] bg-transparent text-center text-headline text-ink tabular-nums outline-none focus-visible:bg-surface"
              />
              <StepButton label={t.courses.oneMore} icon="plus" onClick={() => step(1)} disabled={Number(count) >= settings.maxRequiredCount} />
            </div>
          </FieldRow>
        </FieldGroup>
        <FieldGroup title={t.courses.countsWhen}>
          <RoleSwitch
            label={t.courses.countsWhen}
            value={countsAs}
            onChange={setCountsAs}
            options={[
              { value: "main", label: t.courses.roleMain, icon: "main" },
              { value: "assistant", label: t.courses.roleAssistant, icon: "assistant" },
              { value: "either", label: t.courses.either, icon: "either" },
            ]}
          />
        </FieldGroup>
        <FormError message={check.message ?? error} />
      </form>
    </Window>
  );
}

function StepButton({ label, icon, onClick, disabled }: { label: string; icon: "minus" | "plus"; onClick: () => void; disabled: boolean }) {
  return (
    <button type="button" aria-label={label} title={label} onClick={onClick} disabled={disabled} className="sd-press flex h-8 w-10 items-center justify-center rounded-[7px] text-ink disabled:opacity-40">
      <Icon name={icon} size={18} weight={2.2} />
    </button>
  );
}

/** Main | Assistant (| Either) in a white group of its own. */
function RoleSwitch<T extends string>(props: Parameters<typeof Segmented<T>>[0]) {
  return (
    <div className="px-3 py-2">
      <Segmented {...props} />
    </div>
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
  const t = useT();
  const listId = useId();
  const [booked, setBooked] = useState<string[]>([]);
  useEffect(() => {
    listPastTitles().then((r) => r.ok && setBooked(r.data), () => {}); // offline: no suggestions
  }, []);
  const suggestions = [...new Set([...known, ...booked])];
  return (
    <FieldRow icon="tooth" label={t.courses.procedure}>
      <input
        aria-label={t.courses.procedure}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        list={listId}
        maxLength={maxLength}
        required
        autoComplete="off"
        placeholder={t.courses.procedurePlaceholder}
        className="sd-plain-input h-11"
      />
      <datalist id={listId}>
        {suggestions.map((s) => (
          <option key={s} value={s} />
        ))}
      </datalist>
    </FieldRow>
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
  const t = useT();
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
    const day = formatDate("dayMonth", date, settings.formatLocale);
    let r: Awaited<ReturnType<typeof send<"logProcedure">>>;
    try {
      r = await send(
        { kind: "logProcedure", entryId: crypto.randomUUID(), requirementId: requirement.id, performedOn: date, asRole: role },
        t.courses.logLabel(requirement.procedure, day),
      );
    } catch {
      r = { status: "failed", error: t.common.serverUnreachable };
    }
    setBusy(false);
    if (r.status === "sent") onSaved(t.courses.logged(requirement.procedure));
    else if (r.status === "queued") onSaved(t.offline.savedWillSend, true);
    else setError(r.error);
  }
  const formId = useId();
  return (
    <Window title={t.courses.logProcedure(requirement.procedure)} onClose={onClose} done={{ label: t.courses.log, form: formId, disabled: busy }}>
      <form id={formId} {...check.props} onSubmit={submit} className="flex flex-col gap-5.5">
        <FieldGroup>
          <FieldRow icon="calendar" label={t.courses.date}>
            <input
              aria-label={t.courses.date}
              type="date"
              dir="ltr"
              value={date}
              max={settings.today}
              onChange={(e) => setDate(e.target.value)}
              required
              className="sd-datetime rounded-lg bg-fill px-2.5 py-1.5 text-body text-ink"
            />
          </FieldRow>
        </FieldGroup>
        {requirement.countsAs === "either" && (
          <FieldGroup>
            <RoleSwitch
              label={t.courses.iWas}
              value={role}
              onChange={setRole}
              options={[
                { value: "main", label: t.courses.roleMain, icon: "main" },
                { value: "assistant", label: t.courses.roleAssistant, icon: "assistant" },
              ]}
            />
          </FieldGroup>
        )}
        <FormError message={check.message ?? error} />
      </form>
    </Window>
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
  const t = useT();
  const { guard } = useNeedsInternet();
  const { busy, error, run } = useAction();
  return (
    <Window title={title} onClose={onClose}>
      <div className="flex flex-col gap-4 text-subhead text-ink">
        <div className="flex flex-col gap-2 rounded-xl bg-surface p-3.5">{children}</div>
        <FormError message={error} />
        <div className="flex flex-col gap-2">
          <Button variant="destructive" onClick={() => run(action, onDone)} {...guard(confirmLabel, busy)}>{busy ? "…" : confirmLabel}</Button>
          <Button variant="tinted" onClick={onClose} disabled={busy}>{t.courses.keepIt}</Button>
        </div>
      </div>
    </Window>
  );
}
