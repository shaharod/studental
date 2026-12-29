import { AddThisDevice } from "@/components/devices/add-this-device";
import { SettingsPage } from "@/components/settings/settings-parts";
import { appConfig } from "@/config/app.config";
import { APP_ROUTES, SETTINGS_FROM, accountScreenRoute, settingsBackPath, settingsFrom } from "@/lib/app-routes";
import { requireUser } from "@/server/auth/session";
import { getT } from "@/lib/i18n/server";

// Add This Device: opened from the banner on Home / My Patients while this device isn't added. "‹ Back" returns there.
export default async function AddThisDevicePage({ searchParams }: PageProps<"/account/devices/add">) {
  await requireUser();
  const fromParam = settingsFrom((await searchParams)[SETTINGS_FROM]);
  const back = fromParam ? settingsBackPath(fromParam) : APP_ROUTES.home;
  const t = await getT();
  return (
    <SettingsPage back={{ href: back, label: t.common.back }} title={t.devices.titles.add}>
      <AddThisDevice
        approvalCheckSec={appConfig.devices.approvalCheckSec}
        requestMin={appConfig.devices.requestMin}
        doneHref={back}
        startOverHref={accountScreenRoute(APP_ROUTES.accountDevicesStartOver, fromParam)}
      />
    </SettingsPage>
  );
}
