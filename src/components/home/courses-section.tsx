"use client";
/**
 * Home screen, bottom part: my active courses, each with its progress bar and the
 * procedures still needed, and how many past appointments wait for review (Count / Skip on
 * the course page). Tap a course for its page. Archived courses aren't shown.
 * Procedures logged offline that wait to be sent (O2) count already, so progress is worked out here.
 */
import { useT } from "@/lib/i18n/client";
import Link from "next/link";
import { buttonClass } from "@/components/ui/button";
import { Card, SectionHeader } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { ChevronRightIcon, TabCoursesIcon } from "@/components/ui/icons";
import { SplitProgressBar } from "@/components/ui/progress-bar";
import { APP_ROUTES, BACK_FROM, courseRoute } from "@/lib/app-routes";
import type { ActionResult } from "@/lib/calendar/types";
import { courseProgress, progressSegments, type CourseProgress } from "@/lib/courses/progress";
import { reviewCounts } from "@/lib/courses/review";
import type { CoursesData } from "@/lib/courses/types";
import { useWaitingCourses } from "@/components/courses/use-waiting-courses";

/** One course on Home: its progress, and how many past appointments wait for review. */
type HomeCourse = { progress: CourseProgress; toReview: number };

const NO_COURSES: CoursesData = { courses: [], requirements: [], logs: [], toReview: [], planned: [] };

export function CoursesSection({
  courses,
  doneAtPercent,
  requirementColors,
}: {
  courses: ActionResult<CoursesData>;
  doneAtPercent: number;
  requirementColors: number;
}) {
  const t = useT();
  const data = useWaitingCourses(courses.ok ? courses.data : NO_COURSES);
  const toReview = reviewCounts(data);
  // Active courses only, with their progress and appointments to review.
  const result: ActionResult<HomeCourse[]> = courses.ok
    ? {
        ok: true,
        data: data.courses
          .filter((c) => !c.archived)
          .map((c) => ({ progress: courseProgress(c, data.requirements, data.logs, doneAtPercent), toReview: toReview.get(c.id) ?? 0 })),
      }
    : courses;
  return (
    <section aria-labelledby="home-courses">
      <SectionHeader
        title={<span id="home-courses">{t.courses.myCourses}</span>}
        action={
          <Link href={APP_ROUTES.courses} className="text-subhead text-accent">
            {t.courses.seeAll}
          </Link>
        }
      />
      <Card>
        {!result.ok ? (
          <p role="alert" className="p-4 text-subhead">{result.error}</p>
        ) : result.data.length === 0 ? (
          <EmptyState
            icon={<TabCoursesIcon />}
            title={t.courses.noCourses}
            text={t.courses.noCoursesText}
            action={<Link href={APP_ROUTES.courses} className={buttonClass("tinted", "small")}>{t.courses.addCourse}</Link>}
          />
        ) : (
          <ul className="flex flex-col">
            {result.data.map((c) => (
              <CourseRow key={c.progress.course.id} p={c.progress} toReview={c.toReview} colors={requirementColors} />
            ))}
          </ul>
        )}
      </Card>
    </section>
  );
}

function CourseRow({ p, toReview, colors }: { p: CourseProgress; toReview: number; colors: number }) {
  const t = useT();
  const needed = p.requirements.filter((r) => r.left > 0).map((r) => `${r.left} ${r.requirement.procedure}`);
  return (
    <li className="relative after:absolute after:start-4 after:end-0 after:bottom-0 after:h-[0.5px] after:bg-separator last:after:hidden">
      <Link href={courseRoute(p.course.id, BACK_FROM.home)} className="flex items-center gap-3 px-4 py-3 active:bg-fill">
        <span className="flex min-w-0 flex-1 flex-col gap-2">
          <span className="flex items-baseline justify-between gap-3">
            <span className="truncate text-headline text-ink">{p.course.name}</span>
            <span className="shrink-0 text-subhead text-ink-2 tabular-nums">
              {p.required === 0 ? t.courses.noRequirements : p.complete ? t.courses.doneMark : t.courses.doneOf(p.done, p.required)}
            </span>
          </span>
          {p.required > 0 && (
            <SplitProgressBar segments={progressSegments(p, colors)} total={p.required} percent={p.percent} label={`${p.course.name}: ${p.percent}%`} />
          )}
          {needed.length > 0 && <span className="text-subhead text-ink-2">{t.courses.stillNeeded(needed.join(", "))}</span>}
          {toReview > 0 && <span className="text-subhead font-semibold text-accent">{t.courses.toReview(toReview)}</span>}
        </span>
        <span aria-hidden className="sd-flip-rtl text-ink-3">
          <ChevronRightIcon size={16} />
        </span>
      </Link>
    </li>
  );
}
