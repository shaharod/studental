import { AppProviders } from "@/components/app-providers";
import { InboxWatcher } from "@/components/home/requests-inbox";
import { AppFrame } from "@/components/nav/app-frame";
import { TabPages } from "@/components/transitions";
import { OfflineBar } from "@/components/offline/offline-bar";
import { sendPushSoon } from "@/server/admin/push-send";
import { myNames } from "@/server/auth/profile";
import { PaletteSyncFor } from "@/components/appearance/palette-sync-server";
import { LanguageSyncFor } from "@/components/settings/language-sync-server";
import { requireUser } from "@/server/auth/session";
import { calendarSettings } from "@/server/calendar/settings";
import { inboxCounts } from "@/server/inbox/actions";
import { offlineSettings } from "@/server/offline/settings";
import { getLocale } from "@/lib/i18n/server";

// The Inbox's own screen (user 2026-12-22): on the phone, like Account Settings, no tabs; the page
// has its own back button. Computers: the sidebar (components/nav/app-frame.tsx). It keeps what the
// app frame gives every screen (online or not, changes waiting on the device, the unread counts) and the offline bar.
export default async function InboxLayout({ children }: LayoutProps<"/">) {
  const user = await requireUser(); // redirects unless logged in
  sendPushSoon(); // anything still waiting to be sent, as in the app frame
  const [names, counts] = await Promise.all([myNames(user.id), inboxCounts()]);
  return (
    <AppProviders userId={user.id} counts={counts.ok ? counts.data : { schedule: 0, bookings: 0 }}>
      <LanguageSyncFor userId={user.id} />
      <PaletteSyncFor userId={user.id} />
      <InboxWatcher settings={calendarSettings(await getLocale())} userId={user.id} />
      <AppFrame name={names.full} email={user.email} tabs={false} top={<OfflineBar timeZone={offlineSettings().timeZone} showDetails={offlineSettings().showDetails} />}>
        <TabPages>{children}</TabPages>
      </AppFrame>
    </AppProviders>
  );
}
