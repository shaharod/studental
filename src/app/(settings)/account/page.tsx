import Link from "next/link";
import { LogOutEverywhere } from "@/components/log-out-everywhere";
import { SyncSection } from "@/components/patients/sync-section";
import { DeviceSection } from "@/components/pwa/device-section";
import { appConfig } from "@/config/app.config";
import { SETTINGS_FROM, settingsBackPath } from "@/lib/app-routes";
import { requireUser } from "@/server/auth/session";
import { calendarSettings } from "@/server/calendar/settings";

// Account Settings: its own screen, opened from the Account menu (the person icon).
// "‹ Back" returns to the page it was opened from. Log Out lives in the menu; "Log out of all devices" is at the bottom here.
export default async function AccountSettingsPage({ searchParams }: PageProps<"/account">) {
  const user = await requireUser();
  const back = settingsBackPath((await searchParams)[SETTINGS_FROM]);
  return (
    <div className="flex max-w-md flex-col gap-4">
      <div className="flex flex-col gap-2">
        <Link
          href={back}
          className="flex items-center gap-1 self-start text-sm text-zinc-600 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100"
        >
          <span aria-hidden className="text-lg leading-none">‹</span> Back
        </Link>
        <h2 className="text-xl font-semibold">Account Settings</h2>
      </div>
      <p className="text-sm text-zinc-600 dark:text-zinc-400" dir="ltr">{user.email}</p>
      <SyncSection settings={calendarSettings()} userId={user.id} email={user.email} appName={appConfig.pwa.name} />
      <DeviceSection appName={appConfig.pwa.shortName} backupFileOn={appConfig.patients.backupFileOn} />
      <LogOutEverywhere />
    </div>
  );
}
