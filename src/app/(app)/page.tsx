import { CoursesSection, type HomeCourse } from "@/components/home/courses-section";
import { TodaySection } from "@/components/home/today-section";
import { WelcomeDialog } from "@/components/home/welcome-dialog";
import { appConfig } from "@/config/app.config";
import type { ActionResult } from "@/lib/calendar/types";
import { courseProgress } from "@/lib/courses/progress";
import { reviewCounts } from "@/lib/courses/review";
import { WELCOME_PARAM } from "@/lib/auth/routes";
import { homeRange } from "@/lib/home/today";
import { requireUser } from "@/server/auth/session";
import { fetchCalendar } from "@/server/calendar/actions";
import { calendarSettings } from "@/server/calendar/settings";
import { getCoursesData } from "@/server/courses/actions";

// Home: today's appointments (booking requests are in the inbox icon at the top), my courses' progress below. The whole page scrolls.
// Right after a login ("?welcome=1"), the welcome message shows on top (stage E1).
export default async function HomePage({ searchParams }: PageProps<"/">) {
  const user = await requireUser();
  const welcome = (await searchParams)[WELCOME_PARAM] !== undefined;
  const now = new Date();
  const { from, to } = homeRange(now, appConfig.calendar.timeZone, appConfig.home.nextLookaheadDays);
  const [calendar, courses] = await Promise.all([fetchCalendar(from, to), getCoursesData()]);
  // Waiting booking requests aren't appointments yet: they're in the inbox at the top, not in Today.
  const result: typeof calendar = calendar.ok
    ? { ok: true, data: { ...calendar.data, appointments: calendar.data.appointments.filter((a) => a.status !== "requested") } }
    : calendar;
  const settings = calendarSettings();
  // Active courses only, with their progress and appointments to review worked out here (plain data for the page).
  let progress: ActionResult<HomeCourse[]> = courses.ok ? { ok: true, data: [] } : courses;
  if (courses.ok) {
    const toReview = reviewCounts(courses.data);
    progress = {
      ok: true,
      data: courses.data.courses
        .filter((c) => !c.archived)
        .map((c) => ({
          progress: courseProgress(c, courses.data.requirements, courses.data.logs, appConfig.courses.doneAtPercent),
          toReview: toReview.get(c.id) ?? 0,
        })),
    };
  }
  return (
    <div className="flex max-w-2xl flex-col gap-8">
      <TodaySection
        result={result}
        now={now.toISOString()}
        settings={settings}
        userId={user.id}
        clockTickSec={appConfig.home.clockTickSec}
      />
      <CoursesSection result={progress} />
      {welcome && <WelcomeDialog dbName={appConfig.patients.localDbName} userId={user.id} />}
    </div>
  );
}
