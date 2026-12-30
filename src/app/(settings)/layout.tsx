import { DeviceKeyProvider } from "@/components/devices/device-key";
import { InboxCountProvider } from "@/components/inbox/inbox-count";
import { AppFrame } from "@/components/nav/app-frame";
import { TabPages } from "@/components/transitions";
import { myNames } from "@/server/auth/profile";
import { PaletteSyncFor } from "@/components/appearance/palette-sync-server";
import { LanguageSyncFor } from "@/components/settings/language-sync-server";
import { requireUser } from "@/server/auth/session";
import { deviceKeySettings } from "@/server/calendar/settings";
import { inboxCounts } from "@/server/inbox/actions";

// Frame for screens opened from the Account menu (Account Settings, the guide): on the phone no
// tabs, only the page with its own round back button; computers: the sidebar (with the Inbox count).
// This device's key (Revision 4) for My Devices, Add This Device, Approve a Device.
export default async function SettingsLayout({ children }: LayoutProps<"/">) {
  const user = await requireUser(); // redirects unless logged in
  const [names, counts] = await Promise.all([myNames(user.id), inboxCounts()]);
  return (
    <DeviceKeyProvider userId={user.id} settings={deviceKeySettings()}>
      <InboxCountProvider counts={counts.ok ? counts.data : { schedule: 0, bookings: 0 }}>
      <LanguageSyncFor userId={user.id} />
      <PaletteSyncFor userId={user.id} />
        <AppFrame name={names.full} email={user.email} tabs={false}>
          <TabPages>{children}</TabPages>
        </AppFrame>
      </InboxCountProvider>
    </DeviceKeyProvider>
  );
}
