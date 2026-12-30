"use client";
/**
 * Home, "Ongoing Courses": my active courses, shown one of two ways (the switch; saved on the account):
 *  - checklist: what's still to do, one chip per requirement in its color.
 *  - rings: a small ring in the requirement colors, how many are left, and "12/20".
 * Tap a course for its page (the card grows into it). Archived courses aren't shown.
 * Procedures logged offline that wait to be sent (O2) count already, so progress is worked out here.
 */
import Link from "next/link";
import { useState } from "react";
import { useWaitingCourses } from "@/components/courses/use-waiting-courses";
import { OpenCard, OpenLink } from "@/components/transitions";
import { buttonClass, ROW_PRESS } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { ChevronRightIcon, TabCoursesIcon } from "@/components/ui/icons";
import { ProgressRing } from "@/components/ui/progress-ring";
import { Segmented } from "@/components/ui/segmented";
import { APP_ROUTES, BACK_FROM, courseRoute } from "@/lib/app-routes";
import type { HomeCoursesView } from "@/lib/appearance/ui-prefs";
import type { ActionResult } from "@/lib/calendar/types";
import { courseProgress, progressSegments, requirementColor, type CourseProgress } from "@/lib/courses/progress";
import type { CoursesData } from "@/lib/courses/types";
import { useT } from "@/lib/i18n/client";
import { setMyUiPref } from "@/server/appearance/actions";

const NO_COURSES: CoursesData = { courses: [], requirements: [], logs: [], toReview: [], planned: [] };

export function CoursesSection({
  courses,
  view: savedView,
  doneAtPercent,
  requirementColors,
}: {
  courses: ActionResult<CoursesData>;
  /** The switch, as saved on the account. */
  view: HomeCoursesView;
  doneAtPercent: number;
  requirementColors: number;
}) {
  const t = useT();
  const data = useWaitingCourses(courses.ok ? courses.data : NO_COURSES);
  const active = data.courses.filter((c) => !c.archived).map((c) => courseProgress(c, data.requirements, data.logs, doneAtPercent));
  // The tapped choice shows at once; the account's (maybe changed on another device) comes with the next page load.
  const [tapped, setTapped] = useState<{ view: HomeCoursesView; over: HomeCoursesView } | null>(null);
  const view = tapped && tapped.over === savedView ? tapped.view : savedView;

  function choose(next: HomeCoursesView) {
    setTapped({ view: next, over: savedView });
    setMyUiPref("homeCoursesView", next).catch(() => {}); // offline: this visit only
  }

  return (
    <section aria-labelledby="home-courses" className="flex flex-col gap-2.5">
      <div className="flex min-h-8.5 items-center justify-between gap-3 px-1">
        <h2 id="home-courses" className="text-section text-ink">{t.home.ongoingCourses}</h2>
        {active.length > 0 && (
          <Segmented
            label={t.home.coursesView}
            value={view}
            options={[
              { value: "checklist", label: t.home.stillToDo, icon: "checklist", iconOnly: true },
              { value: "rings", label: t.home.progress, icon: "ring", iconOnly: true },
            ]}
            onChange={choose}
            className="w-19"
          />
        )}
      </div>
      <Card>
        {!courses.ok ? (
          <p role="alert" className="p-4 text-subhead">{courses.error}</p>
        ) : active.length === 0 ? (
          <EmptyState
            icon={<TabCoursesIcon />}
            title={t.courses.noCourses}
            text={t.courses.noCoursesText}
            action={<Link href={APP_ROUTES.courses} className={buttonClass("tinted", "small")}><span className="sd-press-text">{t.courses.addCourse}</span></Link>}
          />
        ) : (
          <ul className="flex flex-col">
            {active.map((p) => (
              <li key={p.course.id} className="ms-4 border-separator [&+&]:border-t-[0.5px]">
                <OpenCard id={`course-${p.course.id}`}>
                  <OpenLink href={courseRoute(p.course.id, BACK_FROM.home)} className={`${ROW_PRESS} -ms-4 block bg-surface ps-4 pe-4`}>
                    {view === "rings" ? <RingRow p={p} colors={requirementColors} /> : <ChecklistRow p={p} colors={requirementColors} />}
                  </OpenLink>
                </OpenCard>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </section>
  );
}

function ChecklistRow({ p, colors }: { p: CourseProgress; colors: number }) {
  const t = useT();
  return (
    <span className="sd-press-text sd-press-start flex flex-col gap-2 py-3">
      <span className="flex items-baseline justify-between gap-3">
        <span dir="auto" className="truncate text-body font-semibold text-ink">{p.course.name}</span>
        <span className="shrink-0 text-footnote text-ink-2 tabular-nums">
          {p.required === 0 ? t.courses.noRequirements : p.complete ? t.courses.doneMark : t.courses.doneOf(p.done, p.required)}
        </span>
      </span>
      {p.left > 0 && (
        <span className="flex flex-wrap gap-1.5">
          {p.requirements.map((r, i) =>
            r.left === 0 ? null : (
              <span key={r.requirement.id} className="inline-flex max-w-full items-center gap-1.5 rounded-xl bg-chip py-1 ps-2 pe-2.5 text-footnote text-ink">
                <span aria-hidden className="h-2 w-2 shrink-0 rounded-full" style={{ background: requirementColor(i, colors) }} />
                <span dir="auto" className="min-w-0 truncate">{t.courses.leftOf(r.left, r.requirement.procedure)}</span>
              </span>
            ),
          )}
        </span>
      )}
    </span>
  );
}

function RingRow({ p, colors }: { p: CourseProgress; colors: number }) {
  const t = useT();
  return (
    <span className="sd-press-text sd-press-start flex min-h-14.5 items-center gap-3 py-2 lg:min-h-15">
      <ProgressRing size={36} stroke={5} segments={progressSegments(p, colors)} total={p.required} percent={p.percent} label={`${p.course.name}: ${p.percent}%`} />
      <span className="flex min-w-0 flex-1 flex-col lg:gap-0.5">
        <span dir="auto" className="max-w-full self-start truncate text-body text-ink lg:font-semibold">{p.course.name}</span>
        <span className="text-footnote text-ink-2">
          {p.required === 0 ? t.courses.noRequirements : p.complete ? t.courses.doneMark : t.courses.toGo(p.left)}
        </span>
      </span>
      {p.required > 0 && (
        <span className="shrink-0 text-subhead font-semibold text-ink-2 tabular-nums lg:text-sm lg:font-normal">
          {p.done}/{p.required}
        </span>
      )}
      <span aria-hidden className="sd-flip-rtl shrink-0 text-ink-3">
        <ChevronRightIcon size={16} />
      </span>
    </span>
  );
}
