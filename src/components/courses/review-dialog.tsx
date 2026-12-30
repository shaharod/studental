"use client";
/**
 * To Review: past appointments that may count for this course (stage D2). Each one gets ✓ (Count) or × (Skip).
 *   * "Matches a Requirement": its procedure is one of the course's; ✓ logs it for that one.
 *   * "Other Procedures": pick which of the course's requirements it counts for first.
 * Patient names come from this device (codes otherwise). Nothing counts on its own.
 */
import { DateTime } from "luxon";
import { useId, useState } from "react";
import { useNeedsInternet } from "@/components/offline/needs-internet";
import { useLocalPatients } from "@/components/patients/use-local-patients";
import { IconButton, ROW_PRESS } from "@/components/ui/button";
import { FieldGroup } from "@/components/ui/field-row";
import { FormError } from "@/components/ui/form";
import { Icon } from "@/components/ui/icons";
import { Window } from "@/components/ui/window";
import type { CalendarSettings } from "@/lib/calendar/types";
import { matches, roleFits, type CourseReview } from "@/lib/courses/review";
import type { CoursesSettings, Requirement, ReviewItem } from "@/lib/courses/types";
import { useT } from "@/lib/i18n/client";
import { formatAs } from "@/lib/i18n/format";
import { countAppointment, skipAppointment } from "@/server/courses/actions";

export function ReviewDialog({
  review,
  requirements,
  settings,
  calendarSettings,
  userId,
  onClose,
}: {
  review: CourseReview;
  /** This course's requirements. */
  requirements: Requirement[];
  settings: CoursesSettings;
  calendarSettings: CalendarSettings;
  userId: string;
  /** changed = something was counted or skipped (reload the page). */
  onClose: (changed: boolean) => void;
}) {
  const t = useT();
  const { guard } = useNeedsInternet();
  const local = useLocalPatients(calendarSettings, userId);
  const [done, setDone] = useState<Set<string>>(new Set());
  const [busy, setBusy] = useState<string>();
  const [error, setError] = useState<string>();
  /** The requirement chosen for an appointment. */
  const [chosen, setChosen] = useState<Record<string, string>>({});
  const waiting = (items: ReviewItem[]) => items.filter((i) => !done.has(i.appointmentId));
  // One appointment can match two requirements with the same procedure: it is still one row.
  const matched = waiting([...new Map([...review.byRequirement.values()].flat().map((i) => [i.appointmentId, i])).values()]);
  const other = waiting(review.other);

  async function act(item: ReviewItem, requirementId: string | null) {
    setBusy(item.appointmentId);
    setError(undefined);
    try {
      const r = requirementId ? await countAppointment(item.appointmentId, requirementId) : await skipAppointment(item.appointmentId);
      if (r.ok) setDone((d) => new Set(d).add(item.appointmentId));
      else setError(r.error);
    } catch {
      setError(t.common.serverUnreachable);
    } finally {
      setBusy(undefined);
    }
  }

  function row(item: ReviewItem, isMatch: boolean) {
    const fitting = requirements.filter((r) => (isMatch ? matches(item, r) : roleFits(r.countsAs, item.myRole)));
    const requirementId = chosen[item.appointmentId] ?? (isMatch ? fitting[0]?.id : undefined);
    const what = item.title ?? t.courses.appointment;
    const when = formatAs(sameYear(item.start, settings) ? "day" : "dateYear", item.start, settings);
    const name = item.patientId ? local.byId.get(item.patientId)?.name : undefined;
    const count = guard(t.courses.countFor(what, when), busy !== undefined || !requirementId);
    const skip = guard(t.courses.skipFor(what, when), busy !== undefined);
    return (
      <li key={item.appointmentId} className="border-separator ps-3.5 [&+&]:border-t-[0.5px]">
        <div className="flex min-h-18 flex-wrap items-center gap-2.5 py-2.5 pe-3">
          <DateTile iso={item.start} settings={settings} />
          <span className="flex min-w-0 flex-1 flex-col gap-0.5">
            <span className="text-body font-semibold text-ink">{item.title ?? t.courses.noProcedure}</span>
            <span className="flex items-center gap-1.25 text-footnote text-ink-2">
              <Icon name={item.myRole} size={18} />
              <span className="min-w-0 truncate">
                {item.myRole === "main" ? t.courses.roleMain : t.courses.roleAssistant} · {name ? <bdi>{name}</bdi> : <bdi dir="ltr">{item.patientCode ?? "–"}</bdi>}
              </span>
            </span>
            {fitting.length === 0 ? (
              <span className="text-footnote text-ink-2">{t.courses.noFitting(item.myRole === "main")}</span>
            ) : (
              (!isMatch || fitting.length > 1) && (
                <RequirementPick
                  label={t.courses.requirementFor(what, when)}
                  options={fitting}
                  value={requirementId}
                  onPick={(id) => setChosen((c) => ({ ...c, [item.appointmentId]: id }))}
                />
              )
            )}
          </span>
          <IconButton label={count["aria-label"] ?? t.courses.countFor(what, when)} tone="filled" className="h-9! w-9!" disabled={count.disabled} onClick={() => requirementId && act(item, requirementId)}>
            <Icon name="check" size={18} weight={2.2} />
          </IconButton>
          <IconButton label={skip["aria-label"] ?? t.courses.skipFor(what, when)} tone="soft" className="h-9! w-9!" disabled={skip.disabled} onClick={() => act(item, null)}>
            <Icon name="close" size={16} weight={2.2} />
          </IconButton>
        </div>
      </li>
    );
  }

  return (
    <Window title={t.courses.toReviewTitle} onClose={() => onClose(done.size > 0)}>
      {matched.length + other.length === 0 && <p className="px-1 text-subhead text-ink-2">{t.courses.allReviewed}</p>}
      {matched.length > 0 && (
        <FieldGroup title={t.courses.matchesTitle}>
          <ul>{matched.map((i) => row(i, true))}</ul>
        </FieldGroup>
      )}
      {other.length > 0 && (
        <FieldGroup title={t.courses.otherTitle} note={t.courses.otherText}>
          <ul>{other.map((i) => row(i, false))}</ul>
        </FieldGroup>
      )}
      <FormError message={error} />
    </Window>
  );
}

/** "22" over "DEC". */
function DateTile({ iso, settings }: { iso: string; settings: CoursesSettings }) {
  return (
    <span className="flex h-11.5 w-10.5 shrink-0 flex-col items-center justify-center rounded-field bg-accent-tint text-link">
      <span className="text-headline leading-none font-bold tabular-nums">{DateTime.fromISO(iso, { zone: settings.timeZone }).day}</span>
      <span className="text-[0.6875rem] leading-tight font-semibold uppercase">{formatAs("month", iso, settings)}</span>
    </span>
  );
}

/** Which requirement it counts for: a small drop-down whose list opens under it. */
function RequirementPick({ label, options, value, onPick }: { label: string; options: Requirement[]; value?: string; onPick: (id: string) => void }) {
  const t = useT();
  const [open, setOpen] = useState(false);
  const listId = useId();
  const chosen = options.find((o) => o.id === value);
  return (
    <>
      <button
        type="button"
        aria-label={chosen ? `${label}: ${chosen.procedure}` : label}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? listId : undefined}
        onClick={() => setOpen((o) => !o)}
        className="sd-press mt-1 flex max-w-full items-center gap-1 self-start rounded-lg bg-fill py-1 ps-2.5 pe-1.5 text-sm text-ink"
      >
        <span className="sd-press-text truncate">{chosen?.procedure ?? t.courses.choose}</span>
        <Icon name="upDown" size={14} />
      </button>
      {open && (
        <span role="listbox" id={listId} aria-label={label} className="mt-1 flex flex-col">
          {options.map((o) => (
            <button
              key={o.id}
              type="button"
              role="option"
              aria-selected={o.id === value}
              onClick={() => {
                onPick(o.id);
                setOpen(false);
              }}
              className={`${ROW_PRESS} -mx-2 flex min-h-10 items-center gap-2 px-2 text-start text-subhead ${o.id === value ? "font-medium text-link" : "text-ink"}`}
            >
              <span className="sd-press-text sd-press-start min-w-0 flex-1">{o.procedure}</span>
              {o.id === value && <Icon name="check" size={16} weight={2.2} />}
            </button>
          ))}
        </span>
      )}
    </>
  );
}

function sameYear(iso: string, settings: CoursesSettings): boolean {
  return DateTime.fromISO(iso, { zone: settings.timeZone }).year === DateTime.fromISO(settings.today).year;
}
