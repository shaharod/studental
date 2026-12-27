import { DeviceKeyProvider } from "@/components/devices/device-key";
import { requireUser } from "@/server/auth/session";
import { deviceKeySettings } from "@/server/calendar/settings";

// Frame for screens opened from the Account menu (Account Settings): no greeting and no page links,
// only the page itself, which has its own "‹ Back". This device's key (Revision 4) for My Devices, Add This Device, Approve a Device.
export default async function SettingsLayout({ children }: LayoutProps<"/">) {
  const user = await requireUser(); // redirects unless logged in
  return (
    <DeviceKeyProvider userId={user.id} settings={deviceKeySettings()}>
      <div className="mx-auto flex w-full max-w-5xl flex-1 flex-col px-4 pt-4 pb-6 sm:px-6 sm:pt-6">
        <main className="flex flex-1 flex-col">{children}</main>
      </div>
    </DeviceKeyProvider>
  );
}
