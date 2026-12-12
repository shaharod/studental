import { TodaySection } from "@/components/home/today-section";
import { appConfig } from "@/config/app.config";
import { homeRange } from "@/lib/home/today";
import { requireUser } from "@/server/auth/session";
import { fetchCalendar } from "@/server/calendar/actions";
import { calendarSettings } from "@/server/calendar/settings";

// Home: today's appointments on top (course progress comes below, with the Courses stage).
export default async function HomePage() {
  const user = await requireUser();
  const now = new Date();
  const { from, to } = homeRange(now, appConfig.calendar.timeZone, appConfig.home.nextLookaheadDays);
  const result = await fetchCalendar(from, to);
  return (
    <div className="flex max-w-2xl flex-col gap-8">
      <TodaySection
        result={result}
        now={now.toISOString()}
        settings={calendarSettings()}
        userId={user.id}
        clockTickSec={appConfig.home.clockTickSec}
      />
    </div>
  );
}
