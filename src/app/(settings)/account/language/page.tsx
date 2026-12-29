import { LanguageScreen } from "@/components/settings/language-screen";
import { SettingsPage } from "@/components/settings/settings-parts";
import { appConfig } from "@/config/app.config";
import { SETTINGS_FROM, accountSettingsRoute, settingsFrom } from "@/lib/app-routes";
import { getT } from "@/lib/i18n/server";
import { requireUser } from "@/server/auth/session";

// Account Settings → Language (HE stage): English / Hebrew, and how Hebrew addresses me.
export default async function AccountLanguagePage({ searchParams }: PageProps<"/account/language">) {
  await requireUser();
  const from = settingsFrom((await searchParams)[SETTINGS_FROM]);
  const t = await getT();
  return (
    <SettingsPage back={{ href: accountSettingsRoute(from), label: t.nav.accountSettings }} title={t.settings.language.title}>
      <LanguageScreen locales={appConfig.i18n.locales} />
    </SettingsPage>
  );
}
