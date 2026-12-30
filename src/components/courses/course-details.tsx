"use client";
/**
 * One course: its ring in the requirement colors, "To review" (past appointments that may count), its
 * requirements (tap one to edit it, "3 done ›" for what was logged, "+ Log" to log a procedure), and
 * rename / archive / delete under ⋯.
 * Offline (O2): "+ Log" still works; a procedure logged offline counts at once and waits to be sent.
 */
import { useT } from "@/lib/i18n/client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { DateTime } from "luxon";
import { formatDate } from "@/lib/i18n/format";
import { OpenCard } from "@/components/transitions";
import { ROW_PRESS } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { ChevronRightIcon, Icon, TabCoursesIcon } from "@/components/ui/icons";
import { MenuButton, MenuItem } from "@/components/ui/menu";
import { ProgressRing } from "@/components/ui/progress-ring";
import { APP_ROUTES } from "@/lib/app-routes";
import { countsAsLabel, courseProgress, progressSegments, requirementColor, type CourseProgress, type RequirementProgress } from "@/lib/courses/progress";
import type { CalendarSettings } from "@/lib/calendar/types";
import { courseReview } from "@/lib/courses/review";
import type { Course, CoursesData, CoursesSettings, LogEntry, Requirement } from "@/lib/courses/types";
import { deleteCourse, deleteLogEntry, setCourseArchived } from "@/server/courses/actions";
import { ConfirmDialog, CourseNameDialog, LogDialog, RequirementDialog } from "./course-dialogs";
import { DoneDialog } from "./done-dialog";
import { ReviewDialog } from "./review-dialog";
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
  | { kind: "review" }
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
  const t = useT();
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
    if (r.ok) done(course.archived ? t.courses.unarchivedMsg : t.courses.archivedMsg);
    else setMessage(r.error);
  }

  const more = guard(t.courses.more, archiving);
  return (
    <div className="flex w-full flex-col gap-3 lg:gap-4">
      <div className="flex items-start gap-2.5 pt-0.5">
        <div className="flex min-w-0 flex-1 flex-col items-start gap-1.5">
          <FitLine className="max-w-full text-[1.625rem] leading-[1.15] font-bold tracking-[-0.02em] text-ink">{course.name}</FitLine>
          {course.archived && <span className="rounded-full bg-fill px-2 py-0.5 text-caption font-medium text-(--sd-card-ink)">{t.courses.archived}</span>}
        </div>
        {/* Everything in it needs the server, so offline the button itself is off and says why. */}
        <MenuButton label={more["aria-label"] ?? t.courses.more} icon="more" disabled={more.disabled} width="w-56">
          {(close) => {
            const item = (what: () => void) => () => {
              close();
              what();
            };
            return (
              <>
                <MenuItem icon="pencil" label={t.courses.rename} onClick={item(() => setOpen({ kind: "rename" }))} />
                <MenuItem icon="archive" label={course.archived ? t.courses.unarchive : t.courses.archive} onClick={item(toggleArchived)} />
                <MenuItem icon="trash" danger label={t.courses.deleteCourse} onClick={item(() => setOpen({ kind: "delete" }))} />
              </>
            );
          }}
        </MenuButton>
      </div>

      <OpenCard id={`course-${course.id}`}>
        {progress.required > 0 ? (
          <Card>
            <Summary progress={progress} colors={settings.requirementColors} />
          </Card>
        ) : (
          <Card>
            <EmptyState icon={<TabCoursesIcon />} title={t.courses.noRequirementsTitle} text={t.courses.noRequirementsText} />
          </Card>
        )}
      </OpenCard>
      {message && <p role="status" className="px-1 text-subhead text-ink-2">{message}</p>}

      {review.count > 0 && (
        <button
          type="button"
          onClick={() => setOpen({ kind: "review" })}
          aria-haspopup="dialog"
          className="sd-press flex items-center gap-3 rounded-card bg-accent-tint px-3.5 py-3 text-start text-link [--sd-press-bg:var(--sd-fill)] [--sd-press-ink:var(--sd-card-ink)] lg:bg-[color-mix(in_srgb,var(--color-tile-orange)_14%,var(--sd-surface))] lg:text-(--sd-card-ink)"
        >
          <span className="flex h-7.5 min-w-7.5 shrink-0 items-center justify-center rounded-full bg-accent px-1.5 text-subhead font-bold text-on-accent tabular-nums lg:bg-tile-orange lg:text-black">
            {review.count}
          </span>
          <span className="sd-press-text sd-press-start flex min-w-0 flex-1 flex-col">
            <span className="text-body font-semibold">{t.courses.toReviewCard}</span>
            <span className="text-footnote">{t.courses.toReviewText}</span>
          </span>
          <span aria-hidden className="sd-flip-rtl">
            <ChevronRightIcon size={16} />
          </span>
        </button>
      )}

      {progress.requirements.length > 0 && (
        <>
          <h2 className="mt-1.5 px-1 text-section text-ink lg:mt-0 lg:px-0">{t.courses.requirements}</h2>
          <Card>
            <ul className="flex flex-col">
              {progress.requirements.map((r, i) => (
                <RequirementRow
                  key={r.requirement.id}
                  row={r}
                  color={requirementColor(i, settings.requirementColors)}
                  onEdit={() => setOpen({ kind: "requirement", requirement: r.requirement })}
                  onLog={() => setOpen({ kind: "log", requirement: r.requirement })}
                  onShowDone={() => setOpen({ kind: "done", requirement: r.requirement })}
                />
              ))}
            </ul>
          </Card>
        </>
      )}
      {/* Phone: a wide grey button. Computer: just the words, on the page. */}
      {["flex h-11 bg-fill text-ink lg:hidden", "hidden h-9 self-start px-1 text-link [--sd-press-bg:var(--sd-fill)] [--sd-press-ink:var(--sd-card-link)] lg:flex"].map((look) => (
        <button
          key={look}
          type="button"
          onClick={() => setOpen({ kind: "requirement" })}
          {...guard(t.courses.addRequirementButton)}
          className={`sd-press items-center justify-center rounded-full text-subhead font-semibold disabled:opacity-50 ${look}`}
        >
          <span className="sd-press-text">{t.courses.addRequirementButton}</span>
        </button>
      ))}

      {open?.kind === "rename" && (
        <CourseNameDialog
          title={t.courses.renameTitle}
          courseId={course.id}
          initialName={course.name}
          maxLength={settings.nameMaxLength}
          onClose={() => setOpen(null)}
          onSaved={() => done(t.courses.renamedMsg)}
        />
      )}
      {open?.kind === "delete" && (
        <ConfirmDialog
          title={t.courses.deleteTitle}
          confirmLabel={t.courses.deleteCourse}
          onClose={() => setOpen(null)}
          action={() => deleteCourse(course.id)}
          onDone={() => router.push(APP_ROUTES.courses)}
        >
          <p>
            <strong>{course.name}</strong>
            {t.courses.deleteBody(progress.requirements.length, logs.length)}
          </p>
          <p className="text-ink-2">{t.courses.archiveInstead}</p>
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
          review={review}
          requirements={progress.requirements.map((r) => r.requirement)}
          settings={settings}
          calendarSettings={calendarSettings}
          userId={userId}
          onClose={(changed) => {
            setOpen(null);
            if (changed) {
              setMessage(t.courses.reviewSaved);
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
          title={t.courses.unlogTitle}
          confirmLabel={t.common.delete}
          // Cancel: back to the list it came from.
          onClose={() => setOpen({ kind: "done", requirement: open.from })}
          action={() => deleteLogEntry(open.entry.id)}
          onDone={() => {
            // Back to the "done" list while it still has entries.
            const left = logs.filter((l) => l.requirementId === open.from.id && l.id !== open.entry.id).length;
            done(t.courses.logDeleted);
            if (left > 0) setOpen({ kind: "done", requirement: open.from });
          }}
        >
          <p>
            <strong>{open.procedure}</strong>
            {t.courses.unlogBody(
              formatLogDate(open.entry.performedOn, settings.today, settings.formatLocale),
              open.entry.role === "main" ? t.courses.roleMain : t.courses.roleAssistant,
            )}
          </p>
          {open.entry.fromAppointment && (
            <p className="text-ink-2">{t.courses.fromAppointment}</p>
          )}
        </ConfirmDialog>
      )}
    </div>
  );
}

/** The big ring ("10 of 16"), what's left, and each requirement's color. */
function Summary({ progress: p, colors }: { progress: CourseProgress; colors: number }) {
  const t = useT();
  const ring = {
    segments: progressSegments(p, colors),
    total: p.required,
    percent: p.percent,
    label: `${p.course.name}: ${p.percent}%`,
    children: (
      <>
        <span className="text-title leading-none text-ink tabular-nums">{p.done}</span>
        <span className="text-footnote text-ink-2">{t.courses.ofTotal(p.required)}</span>
      </>
    ),
  };
  return (
    <div className="flex items-center gap-4 p-4 lg:gap-5.5 lg:p-4.5">
      <span className="flex lg:hidden"><ProgressRing size={112} stroke={12} {...ring} /></span>
      <span className="hidden lg:flex"><ProgressRing size={120} stroke={13} {...ring} /></span>
      <div className="flex min-w-0 flex-1 flex-col gap-1.5 lg:gap-2.5">
        <span className="text-headline text-ink">{p.complete ? t.courses.allDone : t.courses.left(p.left)}</span>
        <ul className="flex flex-col gap-1.5 lg:grid lg:grid-cols-[repeat(2,fit-content(50%))] lg:gap-x-4.5 lg:gap-y-2">
          {p.requirements.map((r, i) => (
            <li key={r.requirement.id} className="flex min-w-0 items-center gap-1.5 text-footnote text-ink-2">
              <span aria-hidden className="h-2 w-2 shrink-0 rounded-full" style={{ background: requirementColor(i, colors) }} />
              <span dir="auto" className="truncate">{r.requirement.procedure}</span>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}

function RequirementRow({
  row,
  color,
  onEdit,
  onLog,
  onShowDone,
}: {
  row: RequirementProgress;
  /** This requirement's color (its part of the course's ring). */
  color: string;
  onEdit: () => void;
  onLog: () => void;
  onShowDone: () => void;
}) {
  const t = useT();
  const { guard } = useNeedsInternet();
  const r = row.requirement;
  const ring = {
    segments: [{ key: r.id, value: Math.min(row.done, r.requiredCount), color }],
    total: r.requiredCount,
    percent: row.percent,
    label: `${r.procedure}: ${t.courses.doneOf(row.done, r.requiredCount)}`,
  };
  return (
    <li className="relative flex items-center gap-3 border-separator py-2.5 ps-3.5 pe-2.5 lg:py-3 lg:pe-3.5 [&+&]:border-t-[0.5px]">
      {/* The whole row edits the requirement; "3 done ›" and "+ Log" lie on top of it. */}
      <button type="button" onClick={onEdit} aria-label={t.courses.editProcedure(r.procedure)} {...guard(t.courses.editProcedure(r.procedure))} className={`${ROW_PRESS} absolute inset-0`} />
      <span className="pointer-events-none relative flex lg:hidden">
        <ProgressRing size={44} stroke={5} {...ring}>
          {row.complete ? <Icon name="check" size={16} weight={2.6} className="text-ink" /> : <span className="text-caption font-bold text-ink tabular-nums">{row.done}/{r.requiredCount}</span>}
        </ProgressRing>
      </span>
      <span className="pointer-events-none relative hidden lg:flex">
        <ProgressRing size={34} stroke={5} {...ring} />
      </span>
      <span className="pointer-events-none relative flex min-w-0 flex-1 flex-col">
        <span className="text-body font-semibold text-ink">{r.procedure}</span>
        <span className="flex flex-wrap items-center gap-x-1 text-footnote text-ink-2">
          {countsAsLabel(r.countsAs, t.courses.countsAs)}
          {row.done > 0 && (
            <>
              <span aria-hidden>·</span>
              <button type="button" onClick={onShowDone} aria-label={t.courses.showDone(r.procedure)} className={`${ROW_PRESS} pointer-events-auto -mx-1.5 -my-1 flex items-center gap-0.5 rounded-lg px-1.5 py-1`}>
                {t.courses.doneMore(row.done)}
                <span aria-hidden className="sd-flip-rtl flex"><ChevronRightIcon size={11} /></span>
              </button>
            </>
          )}
        </span>
      </span>
      <span className="pointer-events-none relative hidden min-w-9 text-sm text-ink-2 tabular-nums lg:block">{row.done}/{r.requiredCount}</span>
      <button
        type="button"
        onClick={onLog}
        aria-label={t.courses.logProcedure(r.procedure)}
        className="sd-press relative h-8.5 shrink-0 rounded-full bg-fill px-3 text-sm font-semibold text-ink lg:rounded-field lg:bg-accent-tint lg:text-link"
      >
        <span className="sd-press-text">{t.courses.logButton}</span>
      </button>
    </li>
  );
}

/** "Sun 13 Dec", or with the year when it isn't this year. */
function formatLogDate(isoDate: string, today: string, locale: string): string {
  const sameYear = DateTime.fromISO(isoDate).year === DateTime.fromISO(today).year;
  return formatDate(sameYear ? "day" : "dateYear", isoDate, locale);
}
