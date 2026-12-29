import { MyPasskeys } from "@/components/auth/my-passkeys";
import { SettingsPage, SettingsText } from "@/components/settings/settings-parts";
import { appConfig } from "@/config/app.config";
import { SETTINGS_FROM, accountSettingsRoute, settingsFrom } from "@/lib/app-routes";
import { requireUser } from "@/server/auth/session";
import { formatLocaleOf, getLocale, getT } from "@/lib/i18n/server";

// Account Settings → Passkeys: log in with Face ID, fingerprint or the phone's PIN (Revision 4 step 2).
export default async function PasskeysPage({ searchParams }: PageProps<"/account/passkeys">) {
  await requireUser();
  const from = settingsFrom((await searchParams)[SETTINGS_FROM]);
  const { nameMaxLength, maxPerUser } = appConfig.auth.passkey;
  const t = await getT();
  return (
    <SettingsPage back={{ href: accountSettingsRoute(from), label: t.nav.accountSettings }} title={t.auth.passkeys.title}>
      <SettingsText>
        Log in with Face ID, fingerprint or your phone&apos;s PIN instead of a password. A passkey stays on your phone or
        in your password manager; Studental never sees it.
      </SettingsText>
      <MyPasskeys
        timeZone={appConfig.calendar.timeZone}
        locale={formatLocaleOf(await getLocale())}
        nameMaxLength={nameMaxLength}
        maxPerUser={maxPerUser}
      />
    </SettingsPage>
  );
}
