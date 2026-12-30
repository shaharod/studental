import { ColorThemeScreen } from "@/components/settings/color-theme-screen";
import { SettingsPage } from "@/components/settings/settings-parts";
import { appConfig } from "@/config/app.config";
import { SETTINGS_FROM, accountSettingsRoute, settingsFrom } from "@/lib/app-routes";
import { getPalette } from "@/lib/appearance/server";
import { getT } from "@/lib/i18n/server";
import { mySavedAppearance } from "@/server/appearance/saved";
import { requireUser } from "@/server/auth/session";

// Account Settings → Color Theme (redesign 2): one palette for the whole app, on every device.
export default async function AccountColorThemePage({ searchParams }: PageProps<"/account/color-theme">) {
  const user = await requireUser();
  const from = settingsFrom((await searchParams)[SETTINGS_FROM]);
  const [t, saved, shown] = await Promise.all([getT(), mySavedAppearance(user.id), getPalette()]);
  return (
    <SettingsPage back={{ href: accountSettingsRoute(from), label: t.nav.accountSettings }} title={t.settings.colorTheme.title}>
      <ColorThemeScreen palettes={appConfig.appearance.palettes.map((p) => p.id)} current={saved.palette ?? shown} />
    </SettingsPage>
  );
}
