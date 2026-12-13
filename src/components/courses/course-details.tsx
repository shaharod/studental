"use client";
/**
 * One course: overall progress, its requirements (tap one to edit it, "+ Log" to log a
 * procedure), the procedures I logged (newest first), and rename / archive / delete.
 */
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { DateTime } from "luxon";
import { ArchiveIcon, PencilIcon, TrashIcon } from "@/components/ui/icons";
import { APP_ROUTES } from "@/lib/app-routes";
import { countsAsLabel, courseProgress, type RequirementProgress } from "@/lib/courses/progress";
import type { CalendarSettings } from "@/lib/calendar/types";
import { courseReview, plannedThisWeek } from "@/lib/courses/review";
import type { Course, CoursesData, CoursesSettings, LogEntry, Requirement } from "@/lib/courses/types";
import { deleteCourse, deleteLogEntry, setCourseArchived } from "@/server/courses/actions";
import { ConfirmDialog, CourseNameDialog, LogDialog, RequirementDialog } from "./course-dialogs";
import { ProgressBar } from "./progress-bar";
import { DoneDialog } from "./done-dialog";
import { ReviewDialog, type ReviewTarget } from "./review-dialog";

/** The small icon buttons next to the course name. */
const iconBtnBase = "inline-flex items-center justify-center rounded-md p-2 disabled:opacity-50";
const iconBtn = `${iconBtnBase} text-zinc-700 hover:bg-zinc-100 dark:text-zinc-200 dark:hover:bg-zinc-800`;

type Open =
  | { kind: "rename" }
  | { kind: "delete" }
  | { kind: "requirement"; requirement?: Requirement }
  | { kind: "log"; requirement: Requirement }
  | { kind: "unlog"; entry: LogEntry; procedure: string }
  | { kind: "review"; target: ReviewTarget }
  | { kind: "done"; requirement: Requirement };

/** Where the top back link goes: My Courses, unless the page was opened from Home. */
const MY_COURSES = { href: APP_ROUTES.courses, label: "My Courses" };

export function CourseDetails({
  course,
  data,
  settings,
  back = MY_COURSES,
  calendarSettings,
  userId,
}: {
  course: Course;
  data: CoursesData;
  settings: CoursesSettings;
  back?: { href: string; label: string };
  /** For patient names from this device (review list). */
  calendarSettings: CalendarSettings;
  userId: string;
}) {
  const router = useRouter();
  const [open, setOpen] = useState<Open | null>(null);
  const [message, setMessage] = useState<string>();
  const [showAllLogs, setShowAllLogs] = useState(false);
  const [archiving, setArchiving] = useState(false);

  const progress = courseProgress(course, data.requirements, data.logs, settings.doneAtPercent);
  const requirementIds = new Set(progress.requirements.map((r) => r.requirement.id));
  const procedureOf = new Map(progress.requirements.map((r) => [r.requirement.id, r.requirement.procedure]));
  const logs = data.logs.filter((l) => requirementIds.has(l.requirementId)); // newest first (server order)
  const shownLogs = showAllLogs ? logs : logs.slice(0, settings.recentLogCount);
  const knownProcedures = [...new Set(data.requirements.map((r) => r.procedure))];
  const review = courseReview(course, data);
  const planned = plannedThisWeek(course, data);
  const ownRequirements = progress.requirements.map((r) => r.requirement);

  /** After a change: close the pop-up, say what happened, load the data again. */
  function done(text: string) {
    setOpen(null);
    setMessage(text);
    router.refresh();
  }

  async function toggleArchived() {
    setArchiving(true);
    const r = await setCourseArchived(course.id, !course.archived);
    setArchiving(false);
    if (r.ok) done(course.archived ? "Course moved back to active." : "Course archived.");
    else setMessage(r.error);
  }

  return (
    <div className="flex max-w-2xl flex-col gap-6">
      <div className="flex flex-col gap-2">
        <Link
          href={back.href}
          aria-label={`Back to ${back.label}`}
          className="flex items-center gap-1 self-start text-sm text-zinc-600 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100"
        >
          <span aria-hidden className="text-lg leading-none">‹</span> {back.label}
        </Link>
        <div className="flex flex-col gap-2">
          <div className="flex items-start justify-between gap-3">
            <h2 className="min-w-0 text-xl font-semibold break-words">
              {course.name}
              {course.archived && <span className="ml-2 align-middle text-sm font-normal text-zinc-500 dark:text-zinc-400">Archived</span>}
            </h2>
            {/* Rename, Archive and Delete, on the course name's line. */}
            <div className="-mr-2 flex shrink-0 items-center">
              <button type="button" aria-label="Rename" title="Rename" onClick={() => setOpen({ kind: "rename" })} className={iconBtn}>
                <PencilIcon />
              </button>
              <button
                type="button"
                aria-label={course.archived ? "Unarchive" : "Archive"}
                title={course.archived ? "Unarchive" : "Archive"}
                onClick={toggleArchived}
                disabled={archiving}
                className={iconBtn}
              >
                <ArchiveIcon />
              </button>
              <button
                type="button"
                aria-label="Delete course"
                title="Delete course"
                onClick={() => setOpen({ kind: "delete" })}
                className={`${iconBtnBase} text-red-600 hover:bg-red-50 hover:text-red-700 dark:text-red-400 dark:hover:bg-red-950`}
              >
                <TrashIcon />
              </button>
            </div>
          </div>
          {progress.required > 0 && (
            <div className="flex flex-col gap-1.5">
              <span className="text-sm text-zinc-600 tabular-nums dark:text-zinc-400">
                {progress.complete ? "✓ All done" : `${progress.done} of ${progress.required} done · ${progress.left} left`}
              </span>
              <ProgressBar percent={progress.percent} complete={progress.complete} label={`${course.name}: ${progress.percent}%`} />
            </div>
          )}
        </div>
        {message && <p role="status" className="text-sm text-green-800 dark:text-green-300">{message}</p>}
      </div>

      <section className="flex flex-col gap-2">
        <div className="flex items-center justify-between gap-4">
          <h3 className="font-semibold">Requirements</h3>
          <button
            type="button"
            onClick={() => setOpen({ kind: "requirement" })}
            className="rounded-lg border border-zinc-300 px-3 py-1.5 text-sm font-medium dark:border-zinc-700"
          >
            + Add Requirement
          </button>
        </div>
        {progress.requirements.length === 0 ? (
          <p className="text-sm text-zinc-600 dark:text-zinc-400">
            Add what this course asks for, e.g. 5 composite fillings as main.
          </p>
        ) : (
          <ul className="flex flex-col">
            {progress.requirements.map((r) => (
              <RequirementRow
                key={r.requirement.id}
                row={r}
                onEdit={() => setOpen({ kind: "requirement", requirement: r.requirement })}
                onLog={() => setOpen({ kind: "log", requirement: r.requirement })}
                toReview={review.byRequirement.get(r.requirement.id)?.length ?? 0}
                onReview={() => setOpen({ kind: "review", target: { kind: "requirement", requirement: r.requirement } })}
                onShowDone={() => setOpen({ kind: "done", requirement: r.requirement })}
              />
            ))}
          </ul>
        )}
        {review.other.length > 0 && (
          <button
            type="button"
            onClick={() => setOpen({ kind: "review", target: { kind: "other", requirements: ownRequirements } })}
            className="flex items-center justify-between gap-3 rounded-lg bg-zinc-100 px-3 py-2.5 text-left text-sm dark:bg-zinc-800"
          >
            <span>
              <span className="font-medium">Other procedures</span>
              <span className="text-zinc-600 dark:text-zinc-400"> · {review.other.length} to review</span>
            </span>
            <span aria-hidden className="text-xl leading-none text-zinc-400 dark:text-zinc-500">›</span>
          </button>
        )}
      </section>

      {planned.length > 0 && (
        <section className="flex flex-col gap-2">
          <h3 className="font-semibold">
            This Week
            <span className="ml-2 text-sm font-normal text-zinc-500 dark:text-zinc-400">{planned.length}</span>
          </h3>
          <ul className="flex flex-col">
            {planned.map((p) => (
              <li
                key={p.appointmentId}
                className="relative flex items-center gap-3 py-2 text-sm after:absolute after:inset-x-3 after:bottom-0 after:h-px after:bg-zinc-300/70 last:after:hidden dark:after:bg-zinc-700"
              >
                <span className="w-32 shrink-0 text-zinc-600 tabular-nums dark:text-zinc-400">
                  {DateTime.fromISO(p.start, { zone: settings.timeZone }).setLocale(settings.formatLocale).toFormat("ccc d LLL HH:mm")}
                </span>
                <span className="min-w-0 flex-1 truncate">{p.title ?? "No procedure"}</span>
                <span className="shrink-0 text-zinc-600 dark:text-zinc-400">{p.myRole === "main" ? "Main" : "Assistant"}</span>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="flex flex-col gap-2">
        <h3 className="font-semibold">
          Logged
          {logs.length > 0 && <span className="ml-2 text-sm font-normal text-zinc-500 dark:text-zinc-400">{logs.length}</span>}
        </h3>
        {logs.length === 0 ? (
          <p className="text-sm text-zinc-600 dark:text-zinc-400">Nothing logged yet. Tap &quot;+ Log&quot; after you do a procedure.</p>
        ) : (
          <>
            <ul className="flex flex-col">
              {shownLogs.map((l) => (
                <li
                  key={l.id}
                  className="relative flex items-center gap-3 py-2 text-sm after:absolute after:inset-x-3 after:bottom-0 after:h-px after:bg-zinc-300/70 last:after:hidden dark:after:bg-zinc-700"
                >
                  <span className="w-24 shrink-0 text-zinc-600 tabular-nums dark:text-zinc-400">
                    {formatLogDate(l.performedOn, settings.today, settings.formatLocale)}
                  </span>
                  <span className="min-w-0 flex-1 truncate">{procedureOf.get(l.requirementId)}</span>
                  <span className="shrink-0 text-zinc-600 dark:text-zinc-400">{l.role === "main" ? "Main" : "Assistant"}</span>
                  <button
                    type="button"
                    aria-label={`Delete logged ${procedureOf.get(l.requirementId)}`}
                    onClick={() => setOpen({ kind: "unlog", entry: l, procedure: procedureOf.get(l.requirementId) ?? "" })}
                    className="-me-2 flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-xl leading-none text-zinc-400 hover:bg-zinc-100 hover:text-zinc-700 dark:hover:bg-zinc-800"
                  >
                    ×
                  </button>
                </li>
              ))}
            </ul>
            {logs.length > shownLogs.length && (
              <button type="button" onClick={() => setShowAllLogs(true)} className="self-start text-sm font-medium underline">
                Show all {logs.length}
              </button>
            )}
          </>
        )}
      </section>

      {open?.kind === "rename" && (
        <CourseNameDialog
          title="Rename Course"
          courseId={course.id}
          initialName={course.name}
          maxLength={settings.nameMaxLength}
          onClose={() => setOpen(null)}
          onSaved={() => done("Course renamed.")}
        />
      )}
      {open?.kind === "delete" && (
        <ConfirmDialog
          title="Delete Course?"
          confirmLabel="Delete course"
          onClose={() => setOpen(null)}
          action={() => deleteCourse(course.id)}
          onDone={() => router.push(APP_ROUTES.courses)}
        >
          <p>
            <strong>{course.name}</strong>, its {progress.requirements.length}{" "}
            {progress.requirements.length === 1 ? "requirement" : "requirements"} and the {logs.length} logged{" "}
            {logs.length === 1 ? "procedure" : "procedures"} will be deleted. This can&apos;t be undone.
          </p>
          <p className="text-zinc-600 dark:text-zinc-400">To keep it but hide it, use Archive instead.</p>
        </ConfirmDialog>
      )}
      {open?.kind === "requirement" && (
        <RequirementDialog
          courseId={course.id}
          requirement={open.requirement}
          loggedCount={open.requirement ? logs.filter((l) => l.requirementId === open.requirement!.id).length : 0}
          knownProcedures={knownProcedures}
          settings={settings}
          onClose={() => setOpen(null)}
          onSaved={done}
        />
      )}
      {open?.kind === "review" && (
        <ReviewDialog
          target={open.target}
          items={open.target.kind === "requirement" ? (review.byRequirement.get(open.target.requirement.id) ?? []) : review.other}
          settings={settings}
          calendarSettings={calendarSettings}
          userId={userId}
          onClose={(changed) => {
            setOpen(null);
            if (changed) {
              setMessage("Review saved.");
              router.refresh();
            }
          }}
        />
      )}
      {open?.kind === "done" && (
        <DoneDialog
          requirement={open.requirement}
          logs={logs.filter((l) => l.requirementId === open.requirement.id)}
          settings={settings}
          calendarSettings={calendarSettings}
          userId={userId}
          onClose={() => setOpen(null)}
        />
      )}
      {open?.kind === "log" && (
        <LogDialog requirement={open.requirement} settings={settings} onClose={() => setOpen(null)} onSaved={done} />
      )}
      {open?.kind === "unlog" && (
        <ConfirmDialog
          title="Delete Logged Procedure?"
          confirmLabel="Delete"
          onClose={() => setOpen(null)}
          action={() => deleteLogEntry(open.entry.id)}
          onDone={() => done("Logged procedure deleted.")}
        >
          <p>
            <strong>{open.procedure}</strong> on {formatLogDate(open.entry.performedOn, settings.today, settings.formatLocale)},{" "}
            as {open.entry.role}.
          </p>
          {open.entry.fromAppointment && (
            <p className="text-zinc-600 dark:text-zinc-400">It was counted from an appointment, which goes back to review.</p>
          )}
        </ConfirmDialog>
      )}
    </div>
  );
}

function RequirementRow({
  row,
  onEdit,
  onLog,
  toReview,
  onReview,
  onShowDone,
}: {
  row: RequirementProgress;
  onEdit: () => void;
  onLog: () => void;
  toReview: number;
  onReview: () => void;
  onShowDone: () => void;
}) {
  const r = row.requirement;
  return (
    <li className="relative flex flex-col gap-1 py-2.5 after:absolute after:inset-x-3 after:bottom-0 after:h-px after:bg-zinc-300/70 last:after:hidden dark:after:bg-zinc-700">
      <div className="flex items-center gap-3">
        <button type="button" onClick={onEdit} aria-label={`Edit ${r.procedure}`} className="flex min-w-0 flex-1 flex-col gap-1.5 text-left">
          <span className="flex items-baseline justify-between gap-3 text-sm">
            <span className="min-w-0">
              <span className="font-medium">{r.procedure}</span>
              <span className="text-zinc-600 dark:text-zinc-400"> · {countsAsLabel(r.countsAs)}</span>
            </span>
            <span className="shrink-0 text-zinc-600 tabular-nums dark:text-zinc-400">
              {row.complete && "✓ "}
              {row.done} of {r.requiredCount}
            </span>
          </span>
          <ProgressBar percent={row.percent} complete={row.complete} label={`${r.procedure}: ${row.done} of ${r.requiredCount}`} />
        </button>
        <button
          type="button"
          onClick={onLog}
          aria-label={`Log ${r.procedure}`}
          className="shrink-0 rounded-lg border border-zinc-300 px-3 py-1.5 text-sm font-medium dark:border-zinc-700"
        >
          + Log
        </button>
      </div>
      {(toReview > 0 || row.done > 0) && (
        <div className="flex items-center justify-between gap-3 text-sm">
          {toReview > 0 ? (
            <button type="button" onClick={onReview} className="py-1 font-medium text-zinc-900 underline-offset-2 hover:underline dark:text-zinc-100">
              {toReview} to review ›
            </button>
          ) : (
            <span />
          )}
          {row.done > 0 && (
            <button
              type="button"
              onClick={onShowDone}
              aria-label={`Show done ${r.procedure}`}
              className="py-1 text-zinc-600 underline-offset-2 hover:underline dark:text-zinc-400"
            >
              {row.done} done ›
            </button>
          )}
        </div>
      )}
    </li>
  );
}

/** "Sun 13 Dec", or with the year when it isn't this year. */
function formatLogDate(isoDate: string, today: string, locale: string): string {
  const d = DateTime.fromISO(isoDate).setLocale(locale);
  return d.year === DateTime.fromISO(today).year ? d.toFormat("ccc d LLL") : d.toFormat("d LLL yyyy");
}
