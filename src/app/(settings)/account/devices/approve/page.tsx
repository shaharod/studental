import { ApproveDevice } from "@/components/devices/approve-device";
import { SettingsPage } from "@/components/settings/settings-parts";
import { APP_ROUTES, SETTINGS_FROM, accountScreenRoute, settingsFrom } from "@/lib/app-routes";
import { requireUser } from "@/server/auth/session";
import { getT } from "@/lib/i18n/server";

// Account Settings → My Devices → Approve a Device: scan the new device's QR code, or type its code.
export default async function ApproveDevicePage({ searchParams }: PageProps<"/account/devices/approve">) {
  await requireUser();
  const from = settingsFrom((await searchParams)[SETTINGS_FROM]);
  const devicesHref = accountScreenRoute(APP_ROUTES.accountDevices, from);
  const t = await getT();
  return (
    <SettingsPage back={{ href: devicesHref, label: t.devices.titles.myDevices }} title={t.devices.titles.approve}>
      <ApproveDevice doneHref={devicesHref} />
    </SettingsPage>
  );
}
