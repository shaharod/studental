import { MyDevices } from "@/components/devices/my-devices";
import { UnknownDeviceNote } from "@/components/devices/unknown-device-note";
import { SettingsHeader, SettingsList, SettingsRow } from "@/components/settings/settings-parts";
import { appConfig } from "@/config/app.config";
import { APP_ROUTES, SETTINGS_FROM, accountScreenRoute, accountSettingsRoute, settingsFrom } from "@/lib/app-routes";
import { requireUser } from "@/server/auth/session";

// Account Settings → My Devices: the devices that can read my patient names, and Approve a Device.
export default async function MyDevicesPage({ searchParams }: PageProps<"/account/devices">) {
  await requireUser();
  const from = settingsFrom((await searchParams)[SETTINGS_FROM]);
  return (
    <div className="flex max-w-md flex-col gap-4">
      <SettingsHeader backHref={accountSettingsRoute(from)} backLabel="Account Settings" title="My Devices" />
      <p className="text-sm text-zinc-600 dark:text-zinc-400">
        These devices can read your patient names and phone numbers. They&apos;re locked so that only your devices can open
        them: not Studental, not your partner.
      </p>
      <UnknownDeviceNote />
      <MyDevices
        timeZone={appConfig.calendar.timeZone}
        locale={appConfig.i18n.formatLocale[appConfig.i18n.defaultLocale]}
        nameMaxLength={appConfig.devices.nameMaxLength}
      />
      <SettingsList>
        <SettingsRow href={accountScreenRoute(APP_ROUTES.accountDevicesApprove, from)} label="Approve a Device" />
      </SettingsList>
    </div>
  );
}
