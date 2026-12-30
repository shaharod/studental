"use client";
/**
 * My Courses: every course with its overall progress, archived ones at the bottom.
 * Tap a course for its requirements and logged procedures. Procedures logged offline (O2) count already.
 * Each course is its own card (Home keeps them together in one), with its bar split by requirement colors.
 */
import { useT } from "@/lib/i18n/client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Card, SectionHeader } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { ChevronRightIcon, TabCoursesIcon } from "@/components/ui/icons";
import { PageTitle } from "@/components/ui/page-title";
import { SplitProgressBar } from "@/components/ui/progress-bar";
import { courseRoute } from "@/lib/app-routes";
import { courseProgress, progressSegments, type CourseProgress } from "@/lib/courses/progress";
import { reviewCounts } from "@/lib/courses/review";
import type { CoursesData, CoursesSettings } from "@/lib/courses/types";
import { CourseNameDialog } from "./course-dialogs";
import { useNeedsInternet } from "@/components/offline/needs-internet";
import { useWaitingCourses } from "./use-waiting-courses";

export function CoursesList({ data: serverData, settings }: { data: CoursesData; settings: CoursesSettings }) {
  const t = useT();
  const { guard } = useNeedsInternet();
  const data = useWaitingCourses(serverData);
  const router = useRouter();
  const [adding, setAdding] = useState(false);
  const all = data.courses.map((c) => courseProgress(c, data.requirements, data.logs, settings.doneAtPercent));
  const active = all.filter((p) => !p.course.archived);
  const archived = all.filter((p) => p.course.archived);
  const toReview = reviewCounts(data);

  return (
    <div className="sd-page-grey sd-column mx-auto flex w-full max-w-2xl flex-col gap-7">
      <div className="-mb-7">
        <PageTitle
          titleInHeader
          title={t.courses.myCourses}
          actions={
            <Button variant="tinted" size="small" className="min-h-10" onClick={() => setAdding(true)} {...guard(t.courses.addCourseButton)}>
              {t.courses.addCourseButton}
            </Button>
          }
        />
      </div>

      {active.length > 0 ? (
        <CourseCards rows={active} toReview={toReview} colors={settings.requirementColors} />
      ) : (
        <Card>
          {archived.length === 0 ? (
            <EmptyState
              icon={<TabCoursesIcon />}
              title={t.courses.noCourses}
              text={t.courses.coursesEmptyText}
            />
          ) : (
            <EmptyState icon={<TabCoursesIcon />} title={t.courses.noActive} />
          )}
        </Card>
      )}

      {archived.length > 0 && (
        <section>
          <SectionHeader
            title={
              <>
                {t.courses.archived}
                <span className="ms-2 inline-block text-subhead font-normal text-ink-2">{archived.length}</span>
              </>
            }
          />
          <CourseCards rows={archived} toReview={toReview} colors={settings.requirementColors} muted />
        </section>
      )}

      {adding && (
        <CourseNameDialog
          title={t.courses.addCourseTitle}
          maxLength={settings.nameMaxLength}
          onClose={() => setAdding(false)}
          onSaved={(id) => router.push(courseRoute(id))}
        />
      )}
    </div>
  );
}

function CourseCards({
  rows,
  toReview,
  colors,
  muted = false,
}: {
  rows: CourseProgress[];
  /** Course id -> past appointments waiting for review under it. */
  toReview: Map<string, number>;
  /** How many requirement colors there are. */
  colors: number;
  muted?: boolean;
}) {
  const t = useT();
  return (
    <ul className="flex flex-col gap-3">
      {rows.map((p) => (
        <li key={p.course.id}>
          <Card>
            <Link href={courseRoute(p.course.id)} className={`flex items-center gap-3 p-4 active:bg-fill ${muted ? "opacity-60" : ""}`}>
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
                {(toReview.get(p.course.id) ?? 0) > 0 && (
                  <span className="text-subhead font-semibold text-link">{t.courses.toReview(toReview.get(p.course.id) ?? 0)}</span>
                )}
              </span>
              <span aria-hidden className="sd-flip-rtl text-ink-3">
                <ChevronRightIcon size={16} />
              </span>
            </Link>
          </Card>
        </li>
      ))}
    </ul>
  );
}
