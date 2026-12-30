import { SettingsPage } from "@/components/settings/settings-parts";
import { SetupScreen } from "@/components/settings/setup-screen";
import { SETTINGS_FROM, accountSettingsRoute, settingsFrom } from "@/lib/app-routes";
import { getT } from "@/lib/i18n/server";
import { mySavedAppearance } from "@/server/appearance/saved";
import { requireUser } from "@/server/auth/session";
import { getCoursesData } from "@/server/courses/actions";
import { getPartnerState } from "@/server/partners/actions";
import { pushPublicKey } from "@/server/push/actions";
import { setupProps } from "@/server/home/setup-props";

// Account Settings → Finish Setting Up: the setup steps still to do, also those closed on Home.
export default async function AccountSetupPage({ searchParams }: PageProps<"/account/setup">) {
  const user = await requireUser();
  const from = settingsFrom((await searchParams)[SETTINGS_FROM]);
  const [t, partners, courses, { uiPrefs }, pushKey] = await Promise.all([
    getT(),
    getPartnerState(),
    getCoursesData(),
    mySavedAppearance(user.id),
    pushPublicKey(),
  ]);
  return (
    <SettingsPage back={{ href: accountSettingsRoute(from), label: t.nav.accountSettings }} title={t.home.finishSetup}>
      <SetupScreen
        {...setupProps({
          userId: user.id,
          partners: partners.ok ? partners.data.partners.length : null,
          courses: courses.ok ? courses.data.courses.length : null,
          hiddenTips: uiPrefs.hiddenTips,
          pushKey,
        })}
        from={from}
      />
    </SettingsPage>
  );
}
