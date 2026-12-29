"use client";
/**
 * One course: overall progress, its requirements (tap one to edit it, "+ Log" to log a
 * procedure), the procedures I logged (newest first), and rename / archive / delete.
 * Offline (O2): "+ Log" still works; a procedure logged offline counts at once and waits to be sent.
 */
import { useRouter } from "next/navigation";
import { useState } from "react";
import { DateTime } from "luxon";
import { formatAs, formatDate, formatTime } from "@/lib/i18n/format";
import { Button, buttonClass, IconButton } from "@/components/ui/button";
import { Card, CardRow, SectionHeader } from "@/components/ui/card";
import { ProgressBar, SplitProgressBar } from "@/components/ui/progress-bar";
import { EmptyState } from "@/components/ui/empty-state";
import { ArchiveIcon, PencilIcon, TabCoursesIcon, TrashIcon } from "@/components/ui/icons";
import { APP_ROUTES } from "@/lib/app-routes";
import { countsAsLabel, courseProgress, progressSegments, requirementColor, type RequirementProgress } from "@/lib/courses/progress";
import type { CalendarSettings } from "@/lib/calendar/types";
import { courseReview, plannedThisWeek } from "@/lib/courses/review";
import type { Course, CoursesData, CoursesSettings, LogEntry, Requirement } from "@/lib/courses/types";
import { deleteCourse, deleteLogEntry, setCourseArchived } from "@/server/courses/actions";
import { ConfirmDialog, CourseNameDialog, LogDialog, RequirementDialog } from "./course-dialogs";
import { DoneDialog } from "./done-dialog";
import { ReviewDialog, type ReviewTarget } from "./review-dialog";
import { useNeedsInternet } from "@/components/offline/needs-internet";
import { useWaitingCourses } from "./use-waiting-courses";
import { FitLine } from "@/components/ui/fit-line";

type Open =
  | { kind: "rename" }
  | { kind: "delete" }
  | { kind: "requirement"; requirement?: Requirement }
  | { kind: "log"; requirement: Requirement }
  /** Deleting a log, opened from a requirement's "done" list (back there after). */
  | { kind: "unlog"; entry: LogEntry; procedure: string; from: Requirement }
  | { kind: "review"; target: ReviewTarget }
  | { kind: "done"; requirement: Requirement };

export function CourseDetails({
  course,
  data: serverData,
  settings,
  calendarSettings,
  userId,
}: {
  course: Course;
  data: CoursesData;
  settings: CoursesSettings;
  /** For patient names from this device (review list). */
  calendarSettings: CalendarSettings;
  userId: string;
}) {
  const { guard } = useNeedsInternet();
  const router = useRouter();
  const [open, setOpen] = useState<Open | null>(null);
  const [message, setMessage] = useState<string>();
  const [archiving, setArchiving] = useState(false);
  const data = useWaitingCourses(serverData);

  const progress = courseProgress(course, data.requirements, data.logs, settings.doneAtPercent);
  const requirementIds = new Set(progress.requirements.map((r) => r.requirement.id));
  const logs = data.logs.filter((l) => requirementIds.has(l.requirementId)); // newest first (server order)
  const knownProcedures = [...new Set(data.requirements.map((r) => r.procedure))];
  const review = courseReview(course, data);
  const planned = plannedThisWeek(course, data);
  const ownRequirements = progress.requirements.map((r) => r.requirement);

  /** After a change: close the pop-up, say what happened, load the data again (not for a change that waits on this device). */
  function done(text: string, queued = false) {
    setOpen(null);
    setMessage(text);
    if (!queued) router.refresh();
  }

  async function toggleArchived() {
    setArchiving(true);
    const r = await setCourseArchived(course.id, !course.archived);
    setArchiving(false);
    if (r.ok) done(course.archived ? "Course moved back to active." : "Course archived.");
    else setMessage(r.error);
  }

  return (
    <div className="sd-page-grey sd-column mx-auto flex w-full max-w-2xl flex-col gap-7">
      <section className="flex flex-col gap-4 pt-2">
        {/* The round back button ("‹ <back>") is in the frame's top row (components/nav/top-row.tsx). */}
        <div className="flex items-start justify-between gap-3">
          {/* text-title, not the large title: long course names share the line with three buttons. */}
          <div className="flex min-w-0 flex-col items-start gap-1.5">
            <FitLine className="max-w-full text-title text-ink">{course.name}</FitLine>
            {/* Not Pill: its grey is the page's own grey, so it wouldn't show here. */}
            {course.archived && <span className="rounded-full bg-fill px-2 py-0.5 text-caption font-medium text-ink-2">Archived</span>}
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <IconButton label="Rename" onClick={() => setOpen({ kind: "rename" })} {...guard("Rename")}>
              <PencilIcon />
            </IconButton>
            <IconButton
              label={course.archived ? "Unarchive" : "Archive"}
              onClick={toggleArchived}
              {...guard(course.archived ? "Unarchive" : "Archive", archiving)}
            >
              <ArchiveIcon />
            </IconButton>
            <IconButton label="Delete course" tone="danger" onClick={() => setOpen({ kind: "delete" })} {...guard("Delete course")}>
              <TrashIcon />
            </IconButton>
          </div>
        </div>
        {progress.required > 0 && (
          <Card className="flex flex-col gap-2.5 p-4">
            <span className="text-headline text-ink tabular-nums">
              {progress.complete ? "✓ All done" : `${progress.done} of ${progress.required} done · ${progress.left} left`}
            </span>
            <SplitProgressBar
              segments={progressSegments(progress, settings.requirementColors)}
              total={progress.required}
              percent={progress.percent}
              label={`${course.name}: ${progress.percent}%`}
              size="large"
            />
          </Card>
        )}
        {message && <p role="status" className="px-1 text-subhead text-ink-2">{message}</p>}
      </section>

      <section className="flex flex-col">
        <SectionHeader
          title="Requirements"
          action={
            <Button variant="tinted" size="small" onClick={() => setOpen({ kind: "requirement" })} {...guard("+ Add Requirement")}>
              + Add Requirement
            </Button>
          }
        />
        <Card>
          {progress.requirements.length === 0 ? (
            <EmptyState
              icon={<TabCoursesIcon />}
              title="No Requirements Yet"
              text="Add what this course asks for, e.g. 5 composite fillings as main."
            />
          ) : (
            <ul className="flex flex-col">
              {progress.requirements.map((r, i) => (
                <RequirementRow
                  key={r.requirement.id}
                  row={r}
                  color={requirementColor(i, settings.requirementColors)}
                  onEdit={() => setOpen({ kind: "requirement", requirement: r.requirement })}
                  onLog={() => setOpen({ kind: "log", requirement: r.requirement })}
                  toReview={review.byRequirement.get(r.requirement.id)?.length ?? 0}
                  onReview={() => setOpen({ kind: "review", target: { kind: "requirement", requirement: r.requirement } })}
                  onShowDone={() => setOpen({ kind: "done", requirement: r.requirement })}
                />
              ))}
            </ul>
          )}
        </Card>
        {review.other.length > 0 && (
          <Card className="mt-3">
            <CardRow
              label="Other procedures"
              value={<span className="text-subhead font-semibold text-accent">{review.other.length} to review</span>}
              onClick={() => setOpen({ kind: "review", target: { kind: "other", requirements: ownRequirements } })}
              chevron
            />
          </Card>
        )}
      </section>

      {planned.length > 0 && (
        <section>
          <SectionHeader
            title={
              <>
                This Week
                <span className="ms-2 inline-block text-subhead font-normal text-ink-2">{planned.length}</span>
              </>
            }
          />
          <Card>
            <ul className="flex flex-col">
              {planned.map((p) => (
                <li
                  key={p.appointmentId}
                  className="relative flex items-center gap-3 px-4 py-3 after:absolute after:start-4 after:end-0 after:bottom-0 after:h-[0.5px] after:bg-separator last:after:hidden"
                >
                  <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                    <span className="truncate text-headline text-ink">{p.title ?? "No procedure"}</span>
                    <span className="text-subhead text-ink-2 tabular-nums">
                      {formatAs("day", p.start, settings)} {formatTime(p.start, settings)}
                    </span>
                  </span>
                  <span className="shrink-0 text-subhead text-ink-2">{p.myRole === "main" ? "Main" : "Assistant"}</span>
                </li>
              ))}
            </ul>
          </Card>
        </section>
      )}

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
          <p className="text-ink-2">To keep it but hide it, use Archive instead.</p>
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
          onDelete={(entry) => setOpen({ kind: "unlog", entry, procedure: open.requirement.procedure, from: open.requirement })}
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
          // Cancel: back to the list it came from.
          onClose={() => setOpen({ kind: "done", requirement: open.from })}
          action={() => deleteLogEntry(open.entry.id)}
          onDone={() => {
            // Back to the "done" list while it still has entries.
            const left = logs.filter((l) => l.requirementId === open.from.id && l.id !== open.entry.id).length;
            done("Logged procedure deleted.");
            if (left > 0) setOpen({ kind: "done", requirement: open.from });
          }}
        >
          <p>
            <strong>{open.procedure}</strong> on {formatLogDate(open.entry.performedOn, settings.today, settings.formatLocale)},{" "}
            as {open.entry.role}.
          </p>
          {open.entry.fromAppointment && (
            <p className="text-ink-2">It was counted from an appointment, which goes back to review.</p>
          )}
        </ConfirmDialog>
      )}
    </div>
  );
}

function RequirementRow({
  row,
  color,
  onEdit,
  onLog,
  toReview,
  onReview,
  onShowDone,
}: {
  row: RequirementProgress;
  /** This requirement's color (its part of the course's bar). */
  color: string;
  onEdit: () => void;
  onLog: () => void;
  toReview: number;
  onReview: () => void;
  onShowDone: () => void;
}) {
  const { guard } = useNeedsInternet();
  const r = row.requirement;
  return (
    <li className="relative flex flex-col px-4 py-3 after:absolute after:start-4 after:end-0 after:bottom-0 after:h-[0.5px] after:bg-separator last:after:hidden">
      <div className="flex items-center gap-4">
        <button type="button" onClick={onEdit} aria-label={`Edit ${r.procedure}`} {...guard(`Edit ${r.procedure}`)} className="sd-press flex min-h-11 min-w-0 flex-1 flex-col justify-center gap-2 text-start">
          <span className="flex w-full items-baseline justify-between gap-3">
            <span className="flex min-w-0 flex-col">
              <span className="flex items-center gap-2 text-headline text-ink">
                <span aria-hidden className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: color }} />
                {r.procedure}
              </span>
              <span className="ps-[1.125rem] text-subhead text-ink-2">{countsAsLabel(r.countsAs)}</span>
            </span>
            <span className="shrink-0 text-subhead text-ink-2 tabular-nums">
              {row.complete && "✓ "}
              {row.done} of {r.requiredCount}
            </span>
          </span>
          <ProgressBar percent={row.percent} label={`${r.procedure}: ${row.done} of ${r.requiredCount}`} color={color} />
        </button>
        <button type="button" onClick={onLog} aria-label={`Log ${r.procedure}`} className={`${buttonClass("tinted", "small")} shrink-0 self-center`}>
          + Log
        </button>
      </div>
      {(toReview > 0 || row.done > 0) && (
        <div className="-mb-2 flex items-center justify-between gap-3 text-subhead">
          {toReview > 0 ? (
            <button type="button" onClick={onReview} className="sd-press min-h-11 font-semibold text-accent">
              {toReview} to review ›
            </button>
          ) : (
            <span />
          )}
          {row.done > 0 && (
            <button type="button" onClick={onShowDone} aria-label={`Show done ${r.procedure}`} className="sd-press min-h-11 text-ink-2">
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
  const sameYear = DateTime.fromISO(isoDate).year === DateTime.fromISO(today).year;
  return formatDate(sameYear ? "day" : "dateYear", isoDate, locale);
}
