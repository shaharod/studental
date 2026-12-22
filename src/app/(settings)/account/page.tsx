import { LogOutEverywhere } from "@/components/log-out-everywhere";
import { DeleteMyAccount } from "@/components/settings/delete-my-account";
import { DownloadMyData } from "@/components/settings/download-my-data";
import { SettingsHeader, SettingsList, SettingsRow } from "@/components/settings/settings-parts";
import { MyName } from "@/components/settings/my-name";
import { SyncStatus } from "@/components/settings/sync-status";
import { appConfig } from "@/config/app.config";
import { ROUTES } from "@/lib/auth/routes";
import { APP_ROUTES, SETTINGS_FROM, accountScreenRoute, settingsBackPath, settingsFrom } from "@/lib/app-routes";
import { requireUser } from "@/server/auth/session";
import { getPartnerState } from "@/server/partners/actions";
import { getMyName } from "@/server/profile/actions";

// Account Settings: its own screen, opened from the Account menu (the person icon).
// A short list (like a phone's Settings app): each row opens its own screen with "‹ Account Settings".
// "‹ Back" returns to the page it was opened from. Log Out lives in the menu; "Log out of all devices" and "Delete My Account" (L3) are last here.
export default async function AccountSettingsPage({ searchParams }: PageProps<"/account">) {
  const user = await requireUser();
  const fromParam = (await searchParams)[SETTINGS_FROM];
  const from = settingsFrom(fromParam);
  const [partnerState, myName] = await Promise.all([getPartnerState(), getMyName()]);
  const partnerStatus = partnerState.ok ? partnersStatus(partnerState.data.partners.map((p) => p.name)) : undefined;
  return (
    <div className="flex max-w-md flex-col gap-4">
      <SettingsHeader backHref={settingsBackPath(fromParam)} backLabel="Back" title="Account Settings" />
      <div className="flex flex-col">
        {myName.ok && <MyName name={myName.data} maxLength={appConfig.profile.nameMaxLength} />}
        <p className="text-sm text-zinc-600 dark:text-zinc-400" dir="ltr">{user.email}</p>
      </div>
      <SettingsList>
        <SettingsRow href={accountScreenRoute(APP_ROUTES.accountPartners, from)} label="Partners" status={partnerStatus} />
        <SettingsRow
          href={accountScreenRoute(APP_ROUTES.accountSync, from)}
          label="Sync Across My Devices"
          status={<SyncStatus dbName={appConfig.patients.localDbName} userId={user.id} />}
        />
        <SettingsRow href={accountScreenRoute(APP_ROUTES.accountDevice, from)} label="This Device" />
        <DownloadMyData
          userId={user.id}
          patientsDbName={appConfig.patients.localDbName}
          filePrefix={appConfig.legal.exportFilePrefix}
          timeZone={appConfig.calendar.timeZone}
        />
      </SettingsList>
      <SettingsList>
        <SettingsRow href={ROUTES.privacy} label="Privacy Policy" />
        <SettingsRow href={ROUTES.terms} label="Terms" />
      </SettingsList>
      <LogOutEverywhere />
      <DeleteMyAccount userId={user.id} patientsDbName={appConfig.patients.localDbName} loginHref={`${ROUTES.login}?reason=deleted`} />
    </div>
  );
}

/** The Partners row's status: "None", "Lexie", "Lexie, Owen", or "3 partners". */
function partnersStatus(names: string[]): string {
  if (names.length === 0) return "None";
  return names.length <= 2 ? names.join(", ") : `${names.length} partners`;
}
