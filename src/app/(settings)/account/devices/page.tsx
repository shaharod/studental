import { MyDevices } from "@/components/devices/my-devices";
import { UnknownDeviceNote } from "@/components/devices/unknown-device-note";
import { Icon } from "@/components/ui/icons";
import { Card, CardRow } from "@/components/ui/card";
import { SettingsPage, SettingsText } from "@/components/settings/settings-parts";
import { appConfig } from "@/config/app.config";
import { APP_ROUTES, SETTINGS_FROM, accountScreenRoute, accountSettingsRoute, settingsFrom } from "@/lib/app-routes";
import { requireUser } from "@/server/auth/session";
import { formatLocaleOf, getLocale, getT } from "@/lib/i18n/server";

// Account Settings → My Devices: the devices that can read my patient names, and Approve a Device.
export default async function MyDevicesPage({ searchParams }: PageProps<"/account/devices">) {
  await requireUser();
  const from = settingsFrom((await searchParams)[SETTINGS_FROM]);
  const t = await getT();
  return (
    <SettingsPage back={{ href: accountSettingsRoute(from), label: t.nav.accountSettings }} title={t.devices.titles.myDevices}>
      <SettingsText icon="lock">
        {t.devices.list.intro}
      </SettingsText>
      <UnknownDeviceNote />
      <MyDevices
        timeZone={appConfig.calendar.timeZone}
        locale={formatLocaleOf(await getLocale())}
        nameMaxLength={appConfig.devices.nameMaxLength}
      />
      <Card>
        <CardRow href={accountScreenRoute(APP_ROUTES.accountDevicesApprove, from)} icon={<Icon name="qr" size={18} />} label={t.devices.list.approveRow} detail={t.devices.list.approveDetail} />
      </Card>
    </SettingsPage>
  );
}
