import { StartOver } from "@/components/devices/start-over";
import { SettingsPage } from "@/components/settings/settings-parts";
import { appConfig } from "@/config/app.config";
import { APP_ROUTES, SETTINGS_FROM, accountScreenRoute, settingsFrom } from "@/lib/app-routes";
import { requireUser } from "@/server/auth/session";
import { getT } from "@/lib/i18n/server";

// Start Over: opened from Add This Device by someone who lost every device they used before.
export default async function StartOverPage({ searchParams }: PageProps<"/account/devices/start-over">) {
  await requireUser();
  const from = settingsFrom((await searchParams)[SETTINGS_FROM]);
  const { length, validMin, resendSec } = appConfig.auth.loginCode;
  const t = await getT();
  return (
    <SettingsPage back={{ href: accountScreenRoute(APP_ROUTES.accountDevicesAdd, from), label: t.devices.titles.add }} title={t.devices.titles.startOver}>
      <StartOver doneHref={APP_ROUTES.home} codeSettings={{ length, validMin, resendSec }} />
    </SettingsPage>
  );
}
