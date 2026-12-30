"use client";
/**
 * Courses. Phone: the list (/courses), or one course on its own (/courses/<id>). Computer: the list stays
 * at the start and the course opens next to it (at /courses: the first active one).
 * A window opened from the list covers the course too: the list (sticky, so a layer of its own) is lifted meanwhile.
 * The list or course that belongs only to the computer layout is drawn once the window's width is known,
 * so a phone never holds both (and no course card is on the page twice).
 */
import { DetailFade } from "@/components/transitions";
import { useWide } from "@/components/use-wide";
import type { CalendarSettings } from "@/lib/calendar/types";
import type { CoursesData, CoursesSettings } from "@/lib/courses/types";
import { CourseDetails } from "./course-details";
import { CoursesList } from "./courses-list";

export function CoursesScreen({
  data,
  courseId,
  settings,
  calendarSettings,
  userId,
}: {
  data: CoursesData;
  /** The opened course; null = the list's own page. */
  courseId: string | null;
  settings: CoursesSettings;
  calendarSettings: CalendarSettings;
  userId: string;
}) {
  const wide = useWide();
  const shown = data.courses.find((c) => (courseId ? c.id === courseId : !c.archived));
  return (
    <div className="sd-side-by-side sd-page-grey flex flex-1 flex-col lg:-mx-(--sd-page-x) lg:-mt-8 lg:-mb-6 lg:flex-row">
      <div
        className={`sd-list-pane ${courseId ? "hidden lg:flex" : "flex"} flex-col lg:sticky lg:has-[[aria-modal=true]]:z-50 lg:top-0 lg:h-dvh lg:w-95 lg:shrink-0 lg:overflow-y-auto lg:border-e-[0.5px] lg:border-separator lg:ps-7 lg:pe-5 lg:pt-7 lg:pb-6`}
      >
        {(!courseId || wide) && <CoursesList data={data} settings={settings} openId={wide ? shown?.id : undefined} wide={wide} />}
      </div>
      <DetailFade id={shown?.id ?? "none"} className={`${courseId ? "flex" : "hidden lg:flex"} min-w-0 flex-1 flex-col lg:max-w-160 lg:px-9 lg:pt-7 lg:pb-6`}>
        {shown && (courseId || wide) && (
          <CourseDetails key={shown.id} course={shown} data={data} settings={settings} calendarSettings={calendarSettings} userId={userId} />
        )}
      </DetailFade>
    </div>
  );
}
