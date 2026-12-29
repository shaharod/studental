import { DateTime } from "luxon";
import { NeedsApprovalBanner } from "@/components/devices/needs-approval-banner";
import { SecondDeviceBanner } from "@/components/devices/second-device-banner";
import { UnknownDeviceNote } from "@/components/devices/unknown-device-note";
import { CoursesSection } from "@/components/home/courses-section";
import { TodaySection } from "@/components/home/today-section";
import { WelcomeDialog } from "@/components/home/welcome-dialog";
import { PageTitle } from "@/components/ui/page-title";
import { appConfig } from "@/config/app.config";
import { APP_ROUTES, accountScreenRoute } from "@/lib/app-routes";
import { WELCOME_PARAM } from "@/lib/auth/routes";
import { firstName, greetingFor } from "@/lib/greeting";
import { homeRange } from "@/lib/home/today";
import { formatLocaleOf, getLocale, getT } from "@/lib/i18n/server";
import { myNames } from "@/server/auth/profile";
import { requireUser } from "@/server/auth/session";
import { fetchCalendar } from "@/server/calendar/actions";
import { calendarSettings } from "@/server/calendar/settings";
import { getCoursesData } from "@/server/courses/actions";
import { formatAs } from "@/lib/i18n/format";

// Home: the date and a greeting (by the local hour) as the page's title, then today's appointments (booking requests are in the inbox icon at the top), my courses' progress below. The whole page scrolls.
// Right after a login ("?welcome=1"), the welcome message shows on top (stage E1).
export default async function HomePage({ searchParams }: PageProps<"/">) {
  const user = await requireUser();
  const welcomeParam = (await searchParams)[WELCOME_PARAM];
  const welcome = welcomeParam !== undefined;
  const now = new Date();
  const { from, to } = homeRange(now, appConfig.calendar.timeZone, appConfig.home.nextLookaheadDays);
  const [calendar, courses, names, t, locale] = await Promise.all([
    fetchCalendar(from, to),
    getCoursesData(),
    myNames(user.id),
    getT(),
    getLocale(),
  ]);
  const { timeZone, greetingHours } = appConfig.calendar;
  const formatLocale = formatLocaleOf(locale);
  const local = DateTime.fromJSDate(now, { zone: timeZone });
  const who = firstName(names.display);
  const greeting = `${greetingFor(local.hour, greetingHours, t.home.greeting)}${who ? `, ${who}` : ""}`;
  // Waiting booking requests aren't appointments yet: they're in the inbox at the top, not in Today.
  const result: typeof calendar = calendar.ok
    ? { ok: true, data: { ...calendar.data, appointments: calendar.data.appointments.filter((a) => a.status !== "requested") } }
    : calendar;
  const settings = calendarSettings(await getLocale());
  return (
    <div className="sd-page-grey sd-column mx-auto flex w-full max-w-2xl flex-col gap-7">
      <div className="-mb-4">
        <PageTitle kicker={formatAs("fullDay", now, { formatLocale, timeZone })} title={greeting} />
      </div>
      <NeedsApprovalBanner addHref={accountScreenRoute(APP_ROUTES.accountDevicesAdd, APP_ROUTES.home)} />
      <UnknownDeviceNote />
      <SecondDeviceBanner />
      <TodaySection
        result={result}
        now={now.toISOString()}
        settings={settings}
        userId={user.id}
        clockTickSec={appConfig.home.clockTickSec}
      />
      <CoursesSection courses={courses} doneAtPercent={appConfig.courses.doneAtPercent} requirementColors={appConfig.courses.requirementColors} />
      {welcome && (
        <WelcomeDialog
          // After a password login, offer a passkey for next time (never right after a passkey login).
          passkeyOffer={welcomeParam === "passkey" ? null : appConfig.auth.passkey}
        />
      )}
    </div>
  );
}
