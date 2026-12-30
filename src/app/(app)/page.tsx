import { NeedsApprovalBanner } from "@/components/devices/needs-approval-banner";
import { UnknownDeviceNote } from "@/components/devices/unknown-device-note";
import { CoursesSection } from "@/components/home/courses-section";
import { SetupTips } from "@/components/home/setup-tips";
import { WeekSection } from "@/components/home/week-section";
import { WelcomeDialog } from "@/components/home/welcome-dialog";
import { appConfig } from "@/config/app.config";
import { APP_ROUTES, accountScreenRoute } from "@/lib/app-routes";
import { WELCOME_PARAM } from "@/lib/auth/routes";
import { homeRange } from "@/lib/home/today";
import { getLocale } from "@/lib/i18n/server";
import { mySavedAppearance } from "@/server/appearance/saved";
import { pushPublicKey } from "@/server/push/actions";
import { requireUser } from "@/server/auth/session";
import { fetchCalendar } from "@/server/calendar/actions";
import { calendarSettings } from "@/server/calendar/settings";
import { getCoursesData } from "@/server/courses/actions";

// Home: the date and a greeting are the header's (components/nav/top-row.tsx); here, this week's days with
// the chosen day's appointments, Ongoing Courses, and Finish Setting Up. On a computer the courses are a
// column of their own. (Booking requests are in the inbox icon at the top.) The whole page scrolls.
// Right after a login ("?welcome=1"), the welcome message shows on top (stage E1).
export default async function HomePage({ searchParams }: PageProps<"/">) {
  const user = await requireUser();
  const welcomeParam = (await searchParams)[WELCOME_PARAM];
  const welcome = welcomeParam !== undefined;
  const now = new Date();
  const { from, to } = homeRange(now, appConfig.calendar.timeZone, appConfig.calendar.weekStart, appConfig.home.nextLookaheadDays);
  const [calendar, courses, { uiPrefs }, pushKey] = await Promise.all([
    fetchCalendar(from, to),
    getCoursesData(),
    mySavedAppearance(user.id),
    pushPublicKey(),
  ]);
  // Waiting booking requests aren't appointments yet: they're in the inbox at the top, not in the week.
  const result: typeof calendar = calendar.ok
    ? { ok: true, data: { ...calendar.data, appointments: calendar.data.appointments.filter((a) => a.status !== "requested") } }
    : calendar;
  const settings = calendarSettings(await getLocale());
  return (
    <div className="sd-page-grey sd-column sd-column-wide mx-auto flex w-full flex-col gap-4 lg:gap-6">
      <NeedsApprovalBanner addHref={accountScreenRoute(APP_ROUTES.accountDevicesAdd, APP_ROUTES.home)} />
      <UnknownDeviceNote />
      <div className="sd-home-grid">
        <WeekSection
          result={result}
          now={now.toISOString()}
          settings={settings}
          userId={user.id}
          clockTickSec={appConfig.home.clockTickSec}
        />
        <CoursesSection
          courses={courses}
          view={uiPrefs.homeCoursesView}
          doneAtPercent={appConfig.courses.doneAtPercent}
          requirementColors={appConfig.courses.requirementColors}
        />
        <SetupTips
          hasPartner={calendar.ok ? calendar.data.partners.length > 0 : null}
          hasCourses={courses.ok ? courses.data.courses.length > 0 : null}
          hiddenTips={uiPrefs.hiddenTips}
          appName={appConfig.pwa.shortName}
          backupFileOn={appConfig.patients.backupFileOn}
          userId={user.id}
          pushOwnerKey={appConfig.push.deviceOwnerKey}
          pushHasKey={pushKey.ok && pushKey.data !== null}
        />
      </div>
      {welcome && (
        <WelcomeDialog
          // After a password login, offer a passkey for next time (never right after a passkey login).
          passkeyOffer={welcomeParam === "passkey" ? null : appConfig.auth.passkey}
        />
      )}
    </div>
  );
}
