import { LogOutEverywhere } from "@/components/log-out-everywhere";
import { SettingsHeader, SettingsList, SettingsRow } from "@/components/settings/settings-parts";
import { SyncStatus } from "@/components/settings/sync-status";
import { appConfig } from "@/config/app.config";
import { APP_ROUTES, SETTINGS_FROM, accountScreenRoute, settingsBackPath, settingsFrom } from "@/lib/app-routes";
import { requireUser } from "@/server/auth/session";
import { getPartnerState } from "@/server/partners/actions";

// Account Settings: its own screen, opened from the Account menu (the person icon).
// A short list (like a phone's Settings app): each row opens its own screen with "‹ Account Settings".
// "‹ Back" returns to the page it was opened from. Log Out lives in the menu; "Log out of all devices" is last here.
export default async function AccountSettingsPage({ searchParams }: PageProps<"/account">) {
  const user = await requireUser();
  const fromParam = (await searchParams)[SETTINGS_FROM];
  const from = settingsFrom(fromParam);
  const partnerState = await getPartnerState();
  const partnerStatus = partnerState.ok ? (partnerState.data.partner?.name ?? "None") : undefined;
  return (
    <div className="flex max-w-md flex-col gap-4">
      <SettingsHeader backHref={settingsBackPath(fromParam)} backLabel="Back" title="Account Settings" />
      <p className="text-sm text-zinc-600 dark:text-zinc-400" dir="ltr">{user.email}</p>
      <SettingsList>
        <SettingsRow href={accountScreenRoute(APP_ROUTES.accountPartner, from)} label="Partner" status={partnerStatus} />
        <SettingsRow
          href={accountScreenRoute(APP_ROUTES.accountSync, from)}
          label="Sync Across My Devices"
          status={<SyncStatus dbName={appConfig.patients.localDbName} userId={user.id} />}
        />
        <SettingsRow href={accountScreenRoute(APP_ROUTES.accountDevice, from)} label="This Device" />
      </SettingsList>
      <LogOutEverywhere />
    </div>
  );
}
