"use client";
/**
 * My Courses: Active | Archived, + to add one, and a card per course with its ring in the requirement
 * colors and "N to review". Tap a course: its card grows into the course's page. On a computer the list
 * sits next to the open course, which is marked. Procedures logged offline (O2) count already.
 */
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useNeedsInternet } from "@/components/offline/needs-internet";
import { OpenCard, OpenLink } from "@/components/transitions";
import { IconButton, ROW_PRESS } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { FitLine } from "@/components/ui/fit-line";
import { ChevronRightIcon, Icon, TabCoursesIcon } from "@/components/ui/icons";
import { ProgressRing } from "@/components/ui/progress-ring";
import { Segmented } from "@/components/ui/segmented";
import { courseRoute } from "@/lib/app-routes";
import { courseProgress, progressSegments, type CourseProgress } from "@/lib/courses/progress";
import { reviewCounts } from "@/lib/courses/review";
import type { CoursesData, CoursesSettings } from "@/lib/courses/types";
import { useT } from "@/lib/i18n/client";
import { CourseNameDialog } from "./course-dialogs";
import { useWaitingCourses } from "./use-waiting-courses";

export function CoursesList({
  data: serverData,
  settings,
  openId,
  wide,
}: {
  data: CoursesData;
  settings: CoursesSettings;
  /** The course open next to the list (computers). */
  openId?: string;
  /** Next to an open course (computers): the card doesn't grow into a page. */
  wide: boolean;
}) {
  const t = useT();
  const { guard } = useNeedsInternet();
  const data = useWaitingCourses(serverData);
  const router = useRouter();
  const [adding, setAdding] = useState(false);
  // Opened next to an archived course: its own part of the list.
  const [part, setPart] = useState<"active" | "archived">(() => (data.courses.find((c) => c.id === openId)?.archived ? "archived" : "active"));
  const all = data.courses.map((c) => courseProgress(c, data.requirements, data.logs, settings.doneAtPercent));
  const rows = all.filter((p) => p.course.archived === (part === "archived"));
  const toReview = reviewCounts(data);
  const add = guard(t.courses.addCourseTitle);

  return (
    <div className="flex flex-col gap-2.5 lg:gap-3.5">
      <FitLine className="hidden text-large-title text-ink lg:block">{t.courses.myCourses}</FitLine>
      <div className="flex items-center gap-2">
        <Segmented
          label={t.courses.show}
          value={part}
          options={[
            { value: "active", label: t.courses.active },
            { value: "archived", label: t.courses.archived },
          ]}
          onChange={setPart}
          className="flex-1 rounded-full! lg:max-w-55 lg:me-auto"
        />
        <IconButton label={t.courses.addCourseTitle} tone="soft" onClick={() => setAdding(true)} {...add} aria-haspopup="dialog" aria-expanded={adding}>
          <Icon name="plus" />
        </IconButton>
      </div>
      {rows.length === 0 ? (
        <Card>
          {part === "archived" ? (
            <EmptyState icon={<Icon name="archive" />} title={t.courses.noArchived} />
          ) : all.length === 0 ? (
            <EmptyState icon={<TabCoursesIcon />} title={t.courses.noCourses} text={t.courses.coursesEmptyText} />
          ) : (
            <EmptyState icon={<TabCoursesIcon />} title={t.courses.noActive} />
          )}
        </Card>
      ) : (
        <ul className="flex flex-col gap-2.5 lg:gap-2">
          {rows.map((p) => {
            const row = <CourseRow p={p} toReview={toReview.get(p.course.id) ?? 0} colors={settings.requirementColors} />;
            const current = p.course.id === openId;
            const look = `${ROW_PRESS} block rounded-card shadow-card ${current ? "bg-accent-tint" : "bg-surface"}`;
            return (
              <li key={p.course.id}>
                {wide ? (
                  <Link href={courseRoute(p.course.id)} aria-current={current ? "page" : undefined} className={look}>{row}</Link>
                ) : (
                  <OpenCard id={`course-${p.course.id}`}>
                    <OpenLink href={courseRoute(p.course.id)} className={look}>{row}</OpenLink>
                  </OpenCard>
                )}
              </li>
            );
          })}
        </ul>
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

function CourseRow({ p, toReview, colors }: { p: CourseProgress; toReview: number; colors: number }) {
  const t = useT();
  const ring = {
    segments: progressSegments(p, colors),
    total: p.required,
    percent: p.percent,
    label: `${p.course.name}: ${p.percent}%`,
  };
  return (
    <span className="sd-press-text sd-press-start flex items-center gap-3.5 p-3 lg:gap-3">
      <span className="flex lg:hidden">
        <ProgressRing size={60} stroke={7} {...ring}>
          <span className="text-subhead font-bold text-ink tabular-nums">{p.done}</span>
        </ProgressRing>
      </span>
      <span className="hidden lg:flex">
        <ProgressRing size={44} stroke={6} {...ring} />
      </span>
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span dir="auto" className="self-start line-clamp-2 text-headline text-ink lg:text-body lg:font-semibold">{p.course.name}</span>
        <span className="text-footnote text-ink-2">
          {p.required === 0 ? t.courses.noRequirements : p.complete ? t.courses.doneMark : t.courses.doneAndLeft(p.done, p.required, p.left)}
        </span>
      </span>
      {toReview > 0 && (
        <span className="shrink-0 rounded-full bg-accent-tint px-2.25 py-1 text-caption font-semibold text-link lg:bg-tile-orange/18 lg:text-ink">
          {t.courses.toReview(toReview)}
        </span>
      )}
      <span aria-hidden className="sd-flip-rtl shrink-0 text-ink-3 lg:hidden">
        <ChevronRightIcon size={16} />
      </span>
    </span>
  );
}
