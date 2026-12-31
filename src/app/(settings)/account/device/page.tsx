import { DeviceSection } from "@/components/pwa/device-section";
import { SettingsPage } from "@/components/settings/settings-parts";
import { appConfig } from "@/config/app.config";
import { SETTINGS_FROM, accountSettingsRoute, settingsFrom } from "@/lib/app-routes";
import { requireUser } from "@/server/auth/session";
import { getT } from "@/lib/i18n/server";

// Account Settings → This Device: install the app, and ask the device to keep its data.
export default async function AccountDevicePage({ searchParams }: PageProps<"/account/device">) {
  const user = await requireUser();
  const from = settingsFrom((await searchParams)[SETTINGS_FROM]);
  const t = await getT();
  return (
    <SettingsPage back={{ href: accountSettingsRoute(from), label: t.nav.accountSettings }} title={t.devices.titles.thisDevice}>
      <DeviceSection appName={appConfig.pwa.shortName} backupFileOn={appConfig.patients.backupFileOn && appConfig.patients.namesOn} userId={user.id} pushOwnerKey={appConfig.push.deviceOwnerKey} />
    </SettingsPage>
  );
}
