"use client";
/**
 * What I did for one requirement: every procedure counted for it, newest first.
 * Counted from an appointment: date, time and patient (name from this device, or the code),
 * and a tap opens that appointment on the calendar. Logged by hand: the date only.
 * Each row has a red trash can to delete it (a wrong log); it asks first.
 * A procedure logged offline that waits to be sent (O2) says "Waiting to send"; it can't be deleted yet.
 */
import { useT } from "@/lib/i18n/client";
import Link from "next/link";
import { DateTime } from "luxon";
import { formatAs, formatTime, formatTimeRange } from "@/lib/i18n/format";
import { useLocalPatients } from "@/components/patients/use-local-patients";
import { FieldGroup } from "@/components/ui/field-row";
import { Window } from "@/components/ui/window";
import { ChevronRightIcon, TrashIcon } from "@/components/ui/icons";
import { calendarFocusFromCourse } from "@/lib/app-routes";
import type { CalendarSettings } from "@/lib/calendar/types";
import { countsAsLabel } from "@/lib/courses/progress";
import type { CoursesSettings, LogEntry, Requirement } from "@/lib/courses/types";
import { useNeedsInternet } from "@/components/offline/needs-internet";

export function DoneDialog({
  requirement,
  logs,
  settings,
  calendarSettings,
  userId,
  onDelete,
  onClose,
}: {
  requirement: Requirement;
  /** This requirement's logs, newest first. */
  logs: LogEntry[];
  settings: CoursesSettings;
  calendarSettings: CalendarSettings;
  userId: string;
  /** The trash can on a row: delete that log (the parent asks first). */
  onDelete: (entry: LogEntry) => void;
  onClose: () => void;
}) {
  const t = useT();
  const { guard } = useNeedsInternet();
  const local = useLocalPatients(calendarSettings, userId);
  const zone = settings.timeZone;
  const thisYear = DateTime.fromISO(settings.today).year;
  const o = { formatLocale: settings.formatLocale, timeZone: zone };
  const day = (d: DateTime) => formatAs(d.year === thisYear ? "day" : "dateYear", d, o);

  return (
    <Window title={requirement.procedure} onClose={onClose}>
      <FieldGroup title={`${countsAsLabel(requirement.countsAs, t.courses.countsAs)} · ${t.courses.doneCount(logs.length, requirement.requiredCount)}`}>
        <ul className="flex flex-col text-subhead text-ink">
          {logs.map((l) => {
            const a = l.appointment;
            const rowClass =
              "ms-3.5 flex items-center gap-3 border-separator py-2 pe-3.5 [&+&]:border-t-[0.5px]";
            const role = <span className="shrink-0 text-ink-2">{l.role === "main" ? t.courses.roleMain : t.courses.roleAssistant}</span>;
            const trash = (
              <button
                type="button"
                aria-label={t.courses.deleteLogged(requirement.procedure)}
                title={t.common.delete}
                onClick={() => onDelete(l)}
                {...guard(t.courses.deleteLogged(requirement.procedure), l.waiting)}
                className="sd-press -me-2 flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-danger disabled:opacity-50"
              >
                <TrashIcon />
              </button>
            );
            if (!a) {
              return (
                <li key={l.id} className={rowClass}>
                  <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                    <span className="text-headline">{day(DateTime.fromISO(l.performedOn))}</span>
                    <span className="text-ink-2">
                      {t.courses.loggedByHand}
                      {l.waiting && <span className="ms-2 text-footnote text-ink-2">{t.offline.waitingTag}</span>}
                    </span>
                  </span>
                  {role}
                  {trash}
                </li>
              );
            }
            const start = DateTime.fromISO(a.start, { zone });
            const name = a.patientId ? local.byId.get(a.patientId)?.name : undefined;
            return (
              <li key={l.id} className={rowClass}>
                <Link
                  href={calendarFocusFromCourse(a.id, a.start, requirement.courseId)}
                  aria-label={t.courses.showInCalendar(`${day(start)} ${start.toFormat("HH:mm")}`)}
                  className="flex min-w-0 flex-1 items-center gap-3"
                >
                  <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                    <span className="text-headline">
                      {day(start)}, {formatTimeRange(formatTime(start, o), formatTime(a.end, o), o.formatLocale)}
                    </span>
                    <span className="truncate text-ink-2">
                      {name ?? <span className="font-mono" dir="ltr">{a.patientCode ?? "–"}</span>}
                    </span>
                  </span>
                  {role}
                  <span aria-hidden className="sd-flip-rtl text-ink-3">
                    <ChevronRightIcon size={16} />
                  </span>
                </Link>
                {trash}
              </li>
            );
          })}
        </ul>
      </FieldGroup>
    </Window>
  );
}
