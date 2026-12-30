import { LogOutEverywhere } from "@/components/log-out-everywhere";
import { DeleteMyAccount } from "@/components/settings/delete-my-account";
import { DownloadMyData } from "@/components/settings/download-my-data";
import { GlobeIcon, KeyIcon, PageIcon, PartnersIcon, MobileIcon, ScreenIcon, ShieldIcon } from "@/components/settings/settings-icons";
import { SettingsPage } from "@/components/settings/settings-parts";
import { MyName } from "@/components/settings/my-name";
import { Card, CardRow } from "@/components/ui/card";
import { BookIcon, Icon } from "@/components/ui/icons";
import { appConfig } from "@/config/app.config";
import { ROUTES } from "@/lib/auth/routes";
import { APP_ROUTES, SETTINGS_FROM, accountScreenRoute, guideRoute, settingsBackPath, settingsFrom } from "@/lib/app-routes";
import type { Messages } from "@/lib/i18n/messages";
import { getLocale, getT } from "@/lib/i18n/server";
import { getPalette } from "@/lib/appearance/server";
import { mySavedAppearance } from "@/server/appearance/saved";
import { requireUser } from "@/server/auth/session";
import { getPartnerState } from "@/server/partners/actions";
import { getMyName } from "@/server/profile/actions";

// Account Settings: its own screen, opened from the Account menu (the person icon).
// White cards of rows (like a phone's Settings app): each row opens its own screen, with a round ‹ back here.
// The round ‹ returns to the page it was opened from. Log Out lives in the menu; "Log Out of All Devices" and "Delete My Account" (L3) are last here.
export default async function AccountSettingsPage({ searchParams }: PageProps<"/account">) {
  const user = await requireUser();
  const fromParam = (await searchParams)[SETTINGS_FROM];
  const from = settingsFrom(fromParam);
  const [partnerState, myName, t, look, shown] = await Promise.all([
    getPartnerState(),
    getMyName(),
    getT(),
    mySavedAppearance(user.id),
    getPalette(),
  ]);
  const locale = await getLocale();
  const partnerStatus = partnerState.ok ? partnersStatus(partnerState.data.partners.map((p) => p.name), t) : undefined;
  return (
    <SettingsPage back={{ href: settingsBackPath(fromParam), label: t.settings.back }} title={t.settings.title}>
      {myName.ok ? (
        <MyName name={myName.data} email={user.email} maxLength={appConfig.profile.nameMaxLength} />
      ) : (
        <Card>
          <CardRow label={<span dir="ltr">{user.email}</span>} />
        </Card>
      )}
      <Card>
        <CardRow href={accountScreenRoute(APP_ROUTES.accountPartners, from)} icon={<PartnersIcon />} label={t.settings.rows.partners} value={partnerStatus} />
        <CardRow href={accountScreenRoute(APP_ROUTES.accountDevices, from)} icon={<MobileIcon />} label={t.settings.rows.myDevices} />
        <CardRow href={accountScreenRoute(APP_ROUTES.accountDevice, from)} icon={<ScreenIcon />} label={t.settings.rows.thisDevice} />
        <CardRow href={accountScreenRoute(APP_ROUTES.accountPasskeys, from)} icon={<KeyIcon />} label={t.settings.rows.passkeys} />
      </Card>
      <Card>
        <CardRow
          href={accountScreenRoute(APP_ROUTES.accountColorTheme, from)}
          icon={<Icon name="palette" size={18} />}
          label={t.settings.colorTheme.title}
          value={t.settings.colorTheme.names[look.palette ?? shown]}
        />
        <CardRow
          href={accountScreenRoute(APP_ROUTES.accountLanguage, from)}
          icon={<GlobeIcon />}
          label={t.settings.language.row}
          value={locale === "he" ? t.settings.language.hebrew : t.settings.language.english}
        />
      </Card>
      <Card>
        <DownloadMyData
          userId={user.id}
          patientsDbName={appConfig.patients.localDbName}
          filePrefix={appConfig.legal.exportFilePrefix}
          timeZone={appConfig.calendar.timeZone}
        />
        <CardRow href={guideRoute(from)} icon={<BookIcon size={18} />} tile="grey" label={t.settings.rows.userGuide} />
        <CardRow href={ROUTES.privacy} icon={<ShieldIcon />} tile="grey" label={t.settings.rows.privacy} />
        <CardRow href={ROUTES.terms} icon={<PageIcon />} tile="grey" label={t.settings.rows.terms} />
      </Card>
      <Card>
        <LogOutEverywhere />
        <DeleteMyAccount userId={user.id} patientsDbName={appConfig.patients.localDbName} keyDbName={appConfig.devices.localDbName} loginHref={`${ROUTES.login}?reason=deleted`} />
      </Card>
    </SettingsPage>
  );
}

/** The Partners row's status: "None", "Lexie", "Lexie, Owen", or "3 partners". */
function partnersStatus(names: string[], t: Messages): string {
  if (names.length === 0) return t.settings.partnersNone;
  return names.length <= 2 ? names.join(", ") : t.settings.partnersCount(names.length);
}
