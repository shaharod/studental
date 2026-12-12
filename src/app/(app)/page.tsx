import { CoursesSection } from "@/components/home/courses-section";
import { TodaySection } from "@/components/home/today-section";
import { appConfig } from "@/config/app.config";
import type { ActionResult } from "@/lib/calendar/types";
import { courseProgress, type CourseProgress } from "@/lib/courses/progress";
import { homeRange } from "@/lib/home/today";
import { requireUser } from "@/server/auth/session";
import { fetchCalendar } from "@/server/calendar/actions";
import { calendarSettings } from "@/server/calendar/settings";
import { getCoursesData } from "@/server/courses/actions";

// Home: today's appointments on top, my courses' progress below. The whole page scrolls.
export default async function HomePage() {
  const user = await requireUser();
  const now = new Date();
  const { from, to } = homeRange(now, appConfig.calendar.timeZone, appConfig.home.nextLookaheadDays);
  const [result, courses] = await Promise.all([fetchCalendar(from, to), getCoursesData()]);
  // Active courses only, with their progress worked out here (plain data for the page).
  const progress: ActionResult<CourseProgress[]> = courses.ok
    ? {
        ok: true,
        data: courses.data.courses
          .filter((c) => !c.archived)
          .map((c) => courseProgress(c, courses.data.requirements, courses.data.logs, appConfig.courses.doneAtPercent)),
      }
    : courses;
  return (
    <div className="flex max-w-2xl flex-col gap-8">
      <TodaySection
        result={result}
        now={now.toISOString()}
        settings={calendarSettings()}
        userId={user.id}
        clockTickSec={appConfig.home.clockTickSec}
      />
      <CoursesSection result={progress} />
    </div>
  );
}
