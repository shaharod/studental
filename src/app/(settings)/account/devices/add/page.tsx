import { AddThisDevice } from "@/components/devices/add-this-device";
import { SettingsHeader } from "@/components/settings/settings-parts";
import { appConfig } from "@/config/app.config";
import { APP_ROUTES, SETTINGS_FROM, accountScreenRoute, settingsBackPath, settingsFrom } from "@/lib/app-routes";
import { requireUser } from "@/server/auth/session";

// Add This Device: opened from the banner on Home / My Patients while this device isn't added. "‹ Back" returns there.
export default async function AddThisDevicePage({ searchParams }: PageProps<"/account/devices/add">) {
  await requireUser();
  const fromParam = settingsFrom((await searchParams)[SETTINGS_FROM]);
  const back = fromParam ? settingsBackPath(fromParam) : APP_ROUTES.home;
  return (
    <div className="flex max-w-md flex-col gap-4">
      <SettingsHeader backHref={back} backLabel="Back" title="Add This Device" />
      <AddThisDevice
        approvalCheckSec={appConfig.devices.approvalCheckSec}
        requestMin={appConfig.devices.requestMin}
        doneHref={back}
        startOverHref={accountScreenRoute(APP_ROUTES.accountDevicesStartOver, fromParam)}
      />
    </div>
  );
}
