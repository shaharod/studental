import { ApproveDevice } from "@/components/devices/approve-device";
import { SettingsHeader } from "@/components/settings/settings-parts";
import { appConfig } from "@/config/app.config";
import { APP_ROUTES, SETTINGS_FROM, accountScreenRoute, settingsFrom } from "@/lib/app-routes";
import { requireUser } from "@/server/auth/session";

// Account Settings → My Devices → Approve a Device: scan the new device's QR code, or type its code.
export default async function ApproveDevicePage({ searchParams }: PageProps<"/account/devices/approve">) {
  await requireUser();
  const from = settingsFrom((await searchParams)[SETTINGS_FROM]);
  const devicesHref = accountScreenRoute(APP_ROUTES.accountDevices, from);
  return (
    <div className="flex max-w-md flex-col gap-4">
      <SettingsHeader backHref={devicesHref} backLabel="My Devices" title="Approve a Device" />
      <ApproveDevice
        doneHref={devicesHref}
        codeFormat={{ codeChars: appConfig.devices.codeChars, codeGroup: appConfig.devices.codeGroup, codeAlphabet: appConfig.devices.codeAlphabet }}
      />
    </div>
  );
}
