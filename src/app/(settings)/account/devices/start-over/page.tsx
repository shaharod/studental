import { StartOver } from "@/components/devices/start-over";
import { SettingsHeader } from "@/components/settings/settings-parts";
import { appConfig } from "@/config/app.config";
import { APP_ROUTES, SETTINGS_FROM, accountScreenRoute, settingsFrom } from "@/lib/app-routes";
import { requireUser } from "@/server/auth/session";

// Start Over: opened from Add This Device by someone who lost every device they used before.
export default async function StartOverPage({ searchParams }: PageProps<"/account/devices/start-over">) {
  await requireUser();
  const from = settingsFrom((await searchParams)[SETTINGS_FROM]);
  const { length, validMin, resendSec } = appConfig.auth.loginCode;
  return (
    <div className="flex max-w-md flex-col gap-4">
      <SettingsHeader backHref={accountScreenRoute(APP_ROUTES.accountDevicesAdd, from)} backLabel="Add This Device" title="Start Over" />
      <StartOver doneHref={APP_ROUTES.home} codeSettings={{ length, validMin, resendSec }} />
    </div>
  );
}
