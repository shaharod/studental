"use client";
/**
 * My Courses: every course with its overall progress, archived ones at the bottom.
 * Tap a course for its requirements and logged procedures. Procedures logged offline (O2) count already.
 */
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { courseRoute } from "@/lib/app-routes";
import { courseProgress, type CourseProgress } from "@/lib/courses/progress";
import { reviewCounts } from "@/lib/courses/review";
import type { CoursesData, CoursesSettings } from "@/lib/courses/types";
import { CourseNameDialog } from "./course-dialogs";
import { ProgressBar } from "./progress-bar";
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
    <div className="flex max-w-2xl flex-col gap-6">
      <div className="flex items-center justify-between gap-4">
        <h2 className="text-xl font-semibold">My Courses</h2>
        <button
          type="button"
          onClick={() => setAdding(true)}
          {...guard("+ Add Course")}
          className="rounded-lg border border-zinc-300 px-3 py-1.5 text-sm font-medium disabled:opacity-50 dark:border-zinc-700"
        >
          + Add Course
        </button>
      </div>

      {active.length === 0 ? (
        <p className="text-sm text-zinc-600 dark:text-zinc-400">
          {archived.length === 0
            ? "No courses yet. Add a course, then the procedures it asks for, and log each one you do."
            : "No active courses."}
        </p>
      ) : (
        <CourseRows rows={active} toReview={toReview} />
      )}

      {archived.length > 0 && (
        <section className="flex flex-col gap-2">
          <h3 className="font-semibold text-zinc-600 dark:text-zinc-400">
            Archived
            <span className="ml-2 text-sm font-normal text-zinc-500 dark:text-zinc-400">{archived.length}</span>
          </h3>
          <CourseRows rows={archived} toReview={toReview} muted />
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
          className="relative after:absolute after:inset-x-3 after:bottom-0 after:h-px after:bg-zinc-300/70 last:after:hidden dark:after:bg-zinc-700"
        >
          <Link href={courseRoute(p.course.id)} className={`flex items-center gap-3 py-3 ${muted ? "opacity-60" : ""}`}>
            <span className="flex min-w-0 flex-1 flex-col gap-1.5">
              <span className="flex items-baseline justify-between gap-3">
                <span className="truncate font-medium">{p.course.name}</span>
                <span className="shrink-0 text-sm text-zinc-600 tabular-nums dark:text-zinc-400">
                  {p.required === 0 ? "No requirements yet" : p.complete ? "✓ Done" : `${p.done} of ${p.required}`}
                </span>
              </span>
              {p.required > 0 && <ProgressBar percent={p.percent} complete={p.complete} label={`${p.course.name}: ${p.percent}%`} />}
              {(toReview.get(p.course.id) ?? 0) > 0 && (
                <span className="text-sm font-medium">{toReview.get(p.course.id)} to review</span>
              )}
            </span>
            <span aria-hidden className="text-xl text-zinc-400 dark:text-zinc-500">›</span>
          </Link>
        </li>
      ))}
    </ul>
  );
}
