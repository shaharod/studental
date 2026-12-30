import { InboxWatcher } from "@/components/home/requests-inbox";
import { OfflineBar } from "@/components/offline/offline-bar";
import { AppProviders } from "@/components/app-providers";
import { ConsentGate } from "@/components/legal/consent-gate";
import { AppFrame } from "@/components/nav/app-frame";
import { PaletteSyncFor } from "@/components/appearance/palette-sync-server";
import { TabPages } from "@/components/transitions";
import { InstallBanner } from "@/components/pwa/install-banner";
import { PushOwnerCheck } from "@/components/push/notifications-owner-check";
import { appConfig } from "@/config/app.config";
import { ROUTES } from "@/lib/auth/routes";
import { myNames } from "@/server/auth/profile";
import { LanguageSyncFor } from "@/components/settings/language-sync-server";
import { requireUser } from "@/server/auth/session";
import { inboxCounts } from "@/server/inbox/actions";
import { calendarSettings } from "@/server/calendar/settings";
import { offlineSettings } from "@/server/offline/settings";
import { sendPushSoon } from "@/server/admin/push-send";
import { createSupabaseServerClient } from "@/server/supabase/server-client";
import { getLocale } from "@/lib/i18n/server";

// Frame around the tab pages (Home, Calendar, My Patients, Courses) and the pages under them
// (components/nav/app-frame.tsx): phone = header (title | Inbox, initials) + glass tab bar; computer =
// sidebar.
export default async function AppLayout({ children }: LayoutProps<"/">) {
  const user = await requireUser(); // redirects unless logged in
  sendPushSoon(); // anything still waiting to be sent (a failed try is retried on the next page load)
  const supabase = await createSupabaseServerClient();
  const [names, counts, consent] = await Promise.all([
    myNames(user.id),
    inboxCounts(),
    // L3: has this person accepted the current Privacy Policy + Terms? (If the check fails, don't ask.)
    supabase.rpc("legal_accepted"),
  ]);
  const mustAccept = consent.data === false;
  const offline = offlineSettings();

  return (
    // Online or not (O1; while offline, the bar at the top), changes waiting on the device (O2),
    // the Inbox's unread counts (M2-H).
    <AppProviders userId={user.id} counts={counts.ok ? counts.data : { schedule: 0, bookings: 0 }}>
      <LanguageSyncFor userId={user.id} />
      <PaletteSyncFor userId={user.id} />
      {mustAccept && <ConsentGate privacyHref={ROUTES.privacy} termsHref={ROUTES.terms} />}
      <PushOwnerCheck userId={user.id} ownerKey={appConfig.push.deviceOwnerKey} />
      {/* The Inbox's background work (count, app badge, notifications): once, whatever the width. */}
      <InboxWatcher settings={calendarSettings(await getLocale())} userId={user.id} />
      <AppFrame
        name={names.full} email={user.email}
        tabs
        top={
          <>
            <InstallBanner appName={appConfig.pwa.shortName} snoozeDays={appConfig.pwa.installBannerSnoozeDays} backupFileOn={appConfig.patients.backupFileOn} />
            <OfflineBar timeZone={offline.timeZone} />
          </>
        }
      >
        <TabPages>{children}</TabPages>
      </AppFrame>
    </AppProviders>
  );
}
