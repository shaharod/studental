import { SyncSection } from "@/components/patients/sync-section";
import { SettingsHeader } from "@/components/settings/settings-parts";
import { appConfig } from "@/config/app.config";
import { SETTINGS_FROM, accountSettingsRoute, settingsFrom } from "@/lib/app-routes";
import { requireUser } from "@/server/auth/session";
import { calendarSettings } from "@/server/calendar/settings";

// Account Settings → Sync Across My Devices: turn sync on, add this device, my recovery key and sheet, remove this device.
export default async function AccountSyncPage({ searchParams }: PageProps<"/account/sync">) {
  const user = await requireUser();
  const from = settingsFrom((await searchParams)[SETTINGS_FROM]);
  return (
    <div className="flex max-w-md flex-col gap-4">
      <SettingsHeader backHref={accountSettingsRoute(from)} backLabel="Account Settings" title="Sync Across My Devices" />
      <SyncSection settings={calendarSettings()} userId={user.id} email={user.email} appName={appConfig.pwa.name} />
    </div>
  );
}
