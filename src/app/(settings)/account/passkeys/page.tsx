import { MyPasskeys } from "@/components/auth/my-passkeys";
import { SettingsHeader } from "@/components/settings/settings-parts";
import { appConfig } from "@/config/app.config";
import { SETTINGS_FROM, accountSettingsRoute, settingsFrom } from "@/lib/app-routes";
import { requireUser } from "@/server/auth/session";

// Account Settings → Passkeys: log in with Face ID, fingerprint or the phone's PIN (Revision 4 step 2).
export default async function PasskeysPage({ searchParams }: PageProps<"/account/passkeys">) {
  await requireUser();
  const from = settingsFrom((await searchParams)[SETTINGS_FROM]);
  const { nameMaxLength, maxPerUser } = appConfig.auth.passkey;
  return (
    <div className="flex max-w-md flex-col gap-4">
      <SettingsHeader backHref={accountSettingsRoute(from)} backLabel="Account Settings" title="Passkeys" />
      <p className="text-sm text-zinc-600 dark:text-zinc-400">
        Log in with Face ID, fingerprint or your phone&apos;s PIN instead of a password. A passkey stays on your phone or
        in your password manager; Studental never sees it.
      </p>
      <MyPasskeys
        timeZone={appConfig.calendar.timeZone}
        locale={appConfig.i18n.formatLocale[appConfig.i18n.defaultLocale]}
        nameMaxLength={nameMaxLength}
        maxPerUser={maxPerUser}
      />
    </div>
  );
}
