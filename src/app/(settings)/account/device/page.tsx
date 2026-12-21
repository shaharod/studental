import { DeviceSection } from "@/components/pwa/device-section";
import { SettingsHeader } from "@/components/settings/settings-parts";
import { appConfig } from "@/config/app.config";
import { SETTINGS_FROM, accountSettingsRoute, settingsFrom } from "@/lib/app-routes";
import { requireUser } from "@/server/auth/session";

// Account Settings → This Device: install the app, and ask the device to keep its data.
export default async function AccountDevicePage({ searchParams }: PageProps<"/account/device">) {
  const user = await requireUser();
  const from = settingsFrom((await searchParams)[SETTINGS_FROM]);
  return (
    <div className="flex max-w-md flex-col gap-4">
      <SettingsHeader backHref={accountSettingsRoute(from)} backLabel="Account Settings" title="This Device" />
      <DeviceSection appName={appConfig.pwa.shortName} backupFileOn={appConfig.patients.backupFileOn} userId={user.id} pushOwnerKey={appConfig.push.deviceOwnerKey} />
    </div>
  );
}
