import { DateTime } from "luxon";
import { AccountMenu } from "@/components/account-menu";
import { AppNav } from "@/components/app-nav";
import { GuideLink } from "@/components/guide-link";
import { ConnectionProvider } from "@/components/offline/connection";
import { OfflineBar } from "@/components/offline/offline-bar";
import { OutboxProvider } from "@/components/offline/outbox";
import { RequestsInbox } from "@/components/home/requests-inbox";
import { InboxCountProvider } from "@/components/inbox/inbox-count";
import { TabSlide } from "@/components/tab-slide";
import { InstallBanner } from "@/components/pwa/install-banner";
import { PushOwnerCheck } from "@/components/push/notifications-owner-check";
import { appConfig } from "@/config/app.config";
import { greetingFor } from "@/lib/greeting";
import { requireUser } from "@/server/auth/session";
import { inboxCounts } from "@/server/inbox/actions";
import { calendarSettings } from "@/server/calendar/settings";
import { offlineSettings } from "@/server/offline/settings";
import { sendPushSoon } from "@/server/admin/push-send";
import { createSupabaseServerClient } from "@/server/supabase/server-client";

// Frame around every page after login: the Account menu (person icon), a greeting (by the local hour), the user guide
// (book icon), the Inbox (Schedule | Bookings, with the unread count), and the page links.
export default async function AppLayout({ children }: LayoutProps<"/">) {
  const user = await requireUser(); // redirects unless logged in
  sendPushSoon(); // anything still waiting to be sent (a failed try is retried on the next page load)
  const supabase = await createSupabaseServerClient();
  const [{ data: profile }, counts] = await Promise.all([
    supabase.from("profiles").select("display_name").eq("user_id", user.id).single(),
    inboxCounts(),
  ]);

  const { timeZone, greetingHours } = appConfig.calendar;
  const greeting = greetingFor(DateTime.now().setZone(timeZone).hour, greetingHours);
  const { tabSlideMs } = appConfig.nav;
  const offline = offlineSettings();

  return (
    // Offline (O1): knows whether the app is online; while offline, the bar under the greeting.
    // eslint-disable-next-line react-hooks/purity -- the time this page was made (a copy shown offline keeps it)
    <ConnectionProvider renderedAt={Date.now()} userId={user.id} settings={offline}>
    {/* Offline changes (O2): changes made offline wait on the device and are sent when back online. */}
    <OutboxProvider userId={user.id} settings={offline}>
    {/* M2-H: the unread counts for the header icon, the app badge and the Inbox page. */}
    <InboxCountProvider counts={counts.ok ? counts.data : { schedule: 0, bookings: 0 }}>
    <div className="mx-auto flex w-full max-w-5xl flex-1 flex-col gap-5 px-4 pt-4 pb-6 sm:px-6 sm:pt-6">
      <header className="flex flex-col gap-4">
        <PushOwnerCheck userId={user.id} ownerKey={appConfig.push.deviceOwnerKey} />
        <InstallBanner appName={appConfig.pwa.shortName} snoozeDays={appConfig.pwa.installBannerSnoozeDays} backupFileOn={appConfig.patients.backupFileOn} />
        <div className="flex items-center gap-2">
          <AccountMenu />
          <h1 className="flex-1 text-lg font-semibold">
            {greeting}, {firstName(profile?.display_name)}!
          </h1>
          <GuideLink size={appConfig.nav.headerIconSize} />
          {/* The Inbox icon with a red count: unread messages in the inbox, both tabs (M2-H). */}
          <RequestsInbox
            counts={counts.ok ? counts.data : { schedule: 0, bookings: 0 }}
            now={new Date().toISOString()}
            settings={calendarSettings()}
            userId={user.id}
            badgeMax={appConfig.nav.requestBadgeMax}
            iconSize={appConfig.nav.headerIconSize}
          />
        </div>
        <OfflineBar timeZone={offline.timeZone} />
        <AppNav slideMs={tabSlideMs} />
      </header>
      <main className="flex flex-1 flex-col">
        <TabSlide slideMs={tabSlideMs}>{children}</TabSlide>
      </main>
    </div>
    </InboxCountProvider>
    </OutboxProvider>
    </ConnectionProvider>
  );
}

/** "Addison Forbes Montgomery" -> "Addison". */
function firstName(name: string | null | undefined): string {
  return name?.trim().split(/\s+/)[0] ?? "";
}
