import { SyncSection } from "@/components/patients/sync-section";
import { DeviceSection } from "@/components/pwa/device-section";
import { appConfig } from "@/config/app.config";
import { requireUser } from "@/server/auth/session";
import { calendarSettings } from "@/server/calendar/settings";
import { signOut, signOutEverywhere } from "@/server/auth/actions";

export default async function AccountPage() {
  const user = await requireUser();
  return (
    <div className="flex max-w-md flex-col gap-4">
      <h2 className="text-xl font-semibold">Account</h2>
      <p className="text-sm text-zinc-600 dark:text-zinc-400" dir="ltr">{user.email}</p>
      <form suppressHydrationWarning action={signOut}>
        <button type="submit" className="w-full rounded-lg border border-zinc-300 px-4 py-2 dark:border-zinc-700">
          Log out
        </button>
      </form>
      <form suppressHydrationWarning action={signOutEverywhere}>
        <button type="submit" className="w-full rounded-lg border border-red-300 px-4 py-2 text-red-700 dark:border-red-800 dark:text-red-300">
          Log out on all devices
        </button>
      </form>
      <SyncSection settings={calendarSettings()} userId={user.id} email={user.email} />
      <DeviceSection appName={appConfig.pwa.shortName} backupFileOn={appConfig.patients.backupFileOn} />
    </div>
  );
}
