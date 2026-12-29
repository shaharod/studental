"use client";
/**
 * Past appointments waiting for review (stage D2): each one gets Count or Skip.
 *   * Under a requirement: Count logs it for that requirement.
 *   * "Other procedures": pick which of this course's requirements it counts for first.
 * Patient names come from this device (codes otherwise). Nothing counts on its own.
 */
import { DateTime } from "luxon";
import { formatAs } from "@/lib/i18n/format";
import { useState } from "react";
import { useLocalPatients } from "@/components/patients/use-local-patients";
import { Button, Dialog } from "@/components/ui/dialog";
import { FormError } from "@/components/ui/form";
import type { CalendarSettings } from "@/lib/calendar/types";
import { countsAsLabel } from "@/lib/courses/progress";
import { roleFits } from "@/lib/courses/review";
import type { CoursesSettings, Requirement, ReviewItem } from "@/lib/courses/types";
import { countAppointment, skipAppointment } from "@/server/courses/actions";
import { useNeedsInternet } from "@/components/offline/needs-internet";

export type ReviewTarget =
  | { kind: "requirement"; requirement: Requirement }
  | { kind: "other"; requirements: Requirement[] };

export function ReviewDialog({
  target,
  items,
  settings,
  calendarSettings,
  userId,
  onClose,
}: {
  target: ReviewTarget;
  items: ReviewItem[];
  settings: CoursesSettings;
  calendarSettings: CalendarSettings;
  userId: string;
  /** changed = something was counted or skipped (reload the page). */
  onClose: (changed: boolean) => void;
}) {
  const { guard } = useNeedsInternet();
  const local = useLocalPatients(calendarSettings, userId);
  const [done, setDone] = useState<Set<string>>(new Set());
  const [busy, setBusy] = useState<string>();
  const [error, setError] = useState<string>();
  /** "Other procedures": the requirement chosen for each appointment. */
  const [chosen, setChosen] = useState<Record<string, string>>({});
  const left = items.filter((i) => !done.has(i.appointmentId));

  async function act(item: ReviewItem, action: "count" | "skip") {
    const requirementId = target.kind === "requirement" ? target.requirement.id : chosen[item.appointmentId];
    if (action === "count" && !requirementId) return;
    setBusy(item.appointmentId);
    setError(undefined);
    try {
      const r =
        action === "count" ? await countAppointment(item.appointmentId, requirementId!) : await skipAppointment(item.appointmentId);
      if (r.ok) setDone((d) => new Set(d).add(item.appointmentId));
      else setError(r.error);
    } catch {
      setError("Couldn't reach the server. Please try again.");
    } finally {
      setBusy(undefined);
    }
  }

  const title = target.kind === "requirement" ? "To Review" : "Other Procedures";
  return (
    <Dialog title={title} onClose={() => onClose(done.size > 0)}>
      <div className="flex flex-col gap-4 text-subhead text-ink">
        {target.kind === "requirement" ? (
          <p>
            <span className="text-headline">{target.requirement.procedure}</span>
            <span className="text-ink-2"> · {countsAsLabel(target.requirement.countsAs)}</span>
          </p>
        ) : (
          <p className="text-ink-2">
            Past appointments that don&apos;t match a requirement by name. Choose which requirement of this course each one
            counts for, or skip it.
          </p>
        )}

        {left.length === 0 ? (
          <p className="text-ink-2">All reviewed.</p>
        ) : (
          <ul className="flex flex-col">
            {left.map((item) => {
              const name = item.patientId ? local.byId.get(item.patientId)?.name : undefined;
              const fitting = target.kind === "other" ? target.requirements.filter((r) => roleFits(r.countsAs, item.myRole)) : [];
              const canCount = target.kind === "requirement" || Boolean(chosen[item.appointmentId]);
              return (
                <li
                  key={item.appointmentId}
                  className="relative flex flex-col gap-2 py-3 after:absolute after:inset-x-0 after:bottom-0 after:h-[0.5px] after:bg-separator last:after:hidden"
                >
                  <div className="flex items-center gap-3">
                    <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                      {target.kind === "other" && <span className="text-headline">{item.title ?? "No procedure"}</span>}
                      <span className="text-ink-2">
                        {formatDate(item.start, settings)} · {name ?? <span className="font-mono" dir="ltr">{item.patientCode ?? "–"}</span>} ·{" "}
                        {item.myRole === "main" ? "Main" : "Assistant"}
                      </span>
                    </span>
                    <span className="flex shrink-0 gap-2">
                      <Button
                        variant="filled"
                        size="small"
                        aria-label={`Count ${item.title ?? "appointment"} on ${formatDate(item.start, settings)}`}
                        onClick={() => act(item, "count")}
                        {...guard(`Count ${item.title ?? "appointment"} on ${formatDate(item.start, settings)}`, busy !== undefined || !canCount)}
                      >
                        Count
                      </Button>
                      <Button
                        variant="tinted"
                        size="small"
                        aria-label={`Skip ${item.title ?? "appointment"} on ${formatDate(item.start, settings)}`}
                        onClick={() => act(item, "skip")}
                        {...guard(`Skip ${item.title ?? "appointment"} on ${formatDate(item.start, settings)}`, busy !== undefined)}
                      >
                        Skip
                      </Button>
                    </span>
                  </div>
                  {target.kind === "other" &&
                    (fitting.length === 0 ? (
                      <span className="text-footnote text-ink-2">
                        No requirement of this course counts as {item.myRole}.
                      </span>
                    ) : (
                      <select
                        aria-label={`Requirement for ${item.title ?? "appointment"} on ${formatDate(item.start, settings)}`}
                        value={chosen[item.appointmentId] ?? ""}
                        onChange={(e) => setChosen((c) => ({ ...c, [item.appointmentId]: e.target.value }))}
                        className="sd-input scheme-light-dark"
                      >
                        <option value="">Count towards…</option>
                        {fitting.map((r) => (
                          <option key={r.id} value={r.id}>{r.procedure}</option>
                        ))}
                      </select>
                    ))}
                </li>
              );
            })}
          </ul>
        )}
        <FormError message={error} />
        <Button variant="filled" onClick={() => onClose(done.size > 0)}>Done</Button>
      </div>
    </Dialog>
  );
}

/** "Sun 13 Dec", with the year when it isn't this year. */
function formatDate(iso: string, settings: CoursesSettings): string {
  const sameYear = DateTime.fromISO(iso, { zone: settings.timeZone }).year === DateTime.fromISO(settings.today).year;
  return formatAs(sameYear ? "day" : "dateYear", iso, settings);
}
