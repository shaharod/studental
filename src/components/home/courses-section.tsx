"use client";
/**
 * Home screen, bottom part: my active courses, each with its progress bar and the
 * procedures still needed, and how many past appointments wait for review (Count / Skip on
 * the course page). Tap a course for its page. Archived courses aren't shown.
 * Procedures logged offline that wait to be sent (O2) count already, so progress is worked out here.
 */
import Link from "next/link";
import { ProgressBar } from "@/components/courses/progress-bar";
import { APP_ROUTES, BACK_FROM, courseRoute } from "@/lib/app-routes";
import type { ActionResult } from "@/lib/calendar/types";
import { courseProgress, type CourseProgress } from "@/lib/courses/progress";
import { reviewCounts } from "@/lib/courses/review";
import type { CoursesData } from "@/lib/courses/types";
import { useWaitingCourses } from "@/components/courses/use-waiting-courses";

/** One course on Home: its progress, and how many past appointments wait for review. */
type HomeCourse = { progress: CourseProgress; toReview: number };

const NO_COURSES: CoursesData = { courses: [], requirements: [], logs: [], toReview: [], planned: [] };

export function CoursesSection({ courses, doneAtPercent }: { courses: ActionResult<CoursesData>; doneAtPercent: number }) {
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
    <section className="flex flex-col gap-2" aria-labelledby="home-courses">
      <div className="flex items-baseline justify-between gap-3">
        <h2 id="home-courses" className="text-lg font-semibold">My Courses</h2>
        <Link href={APP_ROUTES.courses} className="text-sm text-zinc-500 hover:text-zinc-800 dark:text-zinc-400">
          All courses ›
        </Link>
      </div>
      {!result.ok ? (
        <p role="alert" className="text-sm">{result.error}</p>
      ) : result.data.length === 0 ? (
        <p className="text-sm text-zinc-600 dark:text-zinc-400">
          No courses yet.{" "}
          <Link href={APP_ROUTES.courses} className="font-medium text-zinc-900 underline dark:text-zinc-100">Add a course</Link>
        </p>
      ) : (
        <ul className="flex flex-col">
          {result.data.map((c) => (
            <CourseRow key={c.progress.course.id} p={c.progress} toReview={c.toReview} />
          ))}
        </ul>
      )}
    </section>
  );
}

function CourseRow({ p, toReview }: { p: CourseProgress; toReview: number }) {
  const needed = p.requirements.filter((r) => r.left > 0).map((r) => `${r.left} ${r.requirement.procedure}`);
  return (
    <li className="relative after:absolute after:inset-x-3 after:bottom-0 after:h-px after:bg-zinc-300/70 last:after:hidden dark:after:bg-zinc-700">
      <Link href={courseRoute(p.course.id, BACK_FROM.home)} className="flex items-center gap-3 py-3 text-sm">
        <span className="flex min-w-0 flex-1 flex-col gap-1.5">
          <span className="flex items-baseline justify-between gap-3">
            <span className="truncate font-medium">{p.course.name}</span>
            <span className="shrink-0 text-zinc-600 tabular-nums dark:text-zinc-400">
              {p.required === 0 ? "No requirements yet" : p.complete ? "✓ Done" : `${p.done} of ${p.required}`}
            </span>
          </span>
          {p.required > 0 && <ProgressBar percent={p.percent} complete={p.complete} label={`${p.course.name}: ${p.percent}%`} />}
          {needed.length > 0 && (
            <span className="text-zinc-600 dark:text-zinc-400">Still needed: {needed.join(", ")}</span>
          )}
          {toReview > 0 && <span className="font-medium">{toReview} to review</span>}
        </span>
        <span aria-hidden className="text-xl text-zinc-400 dark:text-zinc-500">›</span>
      </Link>
    </li>
  );
}
