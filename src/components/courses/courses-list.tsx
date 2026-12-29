"use client";
/**
 * My Courses: every course with its overall progress, archived ones at the bottom.
 * Tap a course for its requirements and logged procedures. Procedures logged offline (O2) count already.
 */
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Card, SectionHeader } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { ChevronRightIcon, TabCoursesIcon } from "@/components/ui/icons";
import { PageTitle } from "@/components/ui/page-title";
import { ProgressBar } from "@/components/ui/progress-bar";
import { courseRoute } from "@/lib/app-routes";
import { courseProgress, type CourseProgress } from "@/lib/courses/progress";
import { reviewCounts } from "@/lib/courses/review";
import type { CoursesData, CoursesSettings } from "@/lib/courses/types";
import { CourseNameDialog } from "./course-dialogs";
import { useNeedsInternet } from "@/components/offline/needs-internet";
import { useWaitingCourses } from "./use-waiting-courses";

export function CoursesList({ data: serverData, settings }: { data: CoursesData; settings: CoursesSettings }) {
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
          title="My Courses"
          actions={
            <Button variant="tinted" size="small" className="min-h-10" onClick={() => setAdding(true)} {...guard("+ Add Course")}>
              + Add Course
            </Button>
          }
        />
      </div>

      <Card>
        {active.length > 0 ? (
          <CourseRows rows={active} toReview={toReview} />
        ) : archived.length === 0 ? (
          <EmptyState
            icon={<TabCoursesIcon />}
            title="No Courses Yet"
            text="Add a course, then the procedures it asks for, and log each one you do."
          />
        ) : (
          <EmptyState icon={<TabCoursesIcon />} title="No Active Courses" />
        )}
      </Card>

      {archived.length > 0 && (
        <section>
          <SectionHeader
            title={
              <>
                Archived
                <span className="ms-2 inline-block text-subhead font-normal text-ink-2">{archived.length}</span>
              </>
            }
          />
          <Card>
            <CourseRows rows={archived} toReview={toReview} muted />
          </Card>
        </section>
      )}

      {adding && (
        <CourseNameDialog
          title="Add Course"
          maxLength={settings.nameMaxLength}
          onClose={() => setAdding(false)}
          onSaved={(id) => router.push(courseRoute(id))}
        />
      )}
    </div>
  );
}

function CourseRows({
  rows,
  toReview,
  muted = false,
}: {
  rows: CourseProgress[];
  /** Course id -> past appointments waiting for review under it. */
  toReview: Map<string, number>;
  muted?: boolean;
}) {
  return (
    <ul className="flex flex-col">
      {rows.map((p) => (
        <li
          key={p.course.id}
          className="relative after:absolute after:start-4 after:end-0 after:bottom-0 after:h-[0.5px] after:bg-separator last:after:hidden"
        >
          <Link href={courseRoute(p.course.id)} className={`flex items-center gap-3 px-4 py-3 active:bg-fill ${muted ? "opacity-60" : ""}`}>
            <span className="flex min-w-0 flex-1 flex-col gap-2">
              <span className="flex items-baseline justify-between gap-3">
                <span className="truncate text-headline text-ink">{p.course.name}</span>
                <span className="shrink-0 text-subhead text-ink-2 tabular-nums">
                  {p.required === 0 ? "No requirements yet" : p.complete ? "✓ Done" : `${p.done} of ${p.required}`}
                </span>
              </span>
              {p.required > 0 && <ProgressBar percent={p.percent} label={`${p.course.name}: ${p.percent}%`} />}
              {(toReview.get(p.course.id) ?? 0) > 0 && (
                <span className="text-subhead font-semibold text-accent">{toReview.get(p.course.id)} to review</span>
              )}
            </span>
            <span aria-hidden className="sd-flip-rtl text-ink-3">
              <ChevronRightIcon size={16} />
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}
