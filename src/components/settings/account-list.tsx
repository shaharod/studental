/**
 * Account Settings' list: who I am, then cards of rows. Each row opens its own screen (phone: a new page;
 * computers: next to the list). Log Out lives in the Account menu; "Log Out of All Devices" and
 * "Delete My Account" (L3) are last here.
 */
import { LogOutEverywhere } from "@/components/log-out-everywhere";
import { Swatch } from "@/components/appearance/swatch";
import { AccountBack, AccountRow, GuideRow } from "@/components/settings/account-row";
import { DeleteMyAccount } from "@/components/settings/delete-my-account";
import { DownloadMyData } from "@/components/settings/download-my-data";
import { MyName } from "@/components/settings/my-name";
import { Card, CardRow } from "@/components/ui/card";
import { FitLine } from "@/components/ui/fit-line";
import { Icon } from "@/components/ui/icons";
import { appConfig } from "@/config/app.config";
import { APP_ROUTES } from "@/lib/app-routes";
import { getPalette } from "@/lib/appearance/server";
import { ROUTES } from "@/lib/auth/routes";
import type { Messages } from "@/lib/i18n/messages";
import { getLocale, getT } from "@/lib/i18n/server";
import { mySavedAppearance } from "@/server/appearance/saved";
import { countMyPasskeys } from "@/server/auth/passkey-actions";
import { listMyDevices } from "@/server/devices/actions";
import { getPartnerState } from "@/server/partners/actions";
import { getMyName } from "@/server/profile/actions";

export async function AccountList({ user }: { user: { id: string; email: string } }) {
  const [partnerState, myName, t, locale, look, shown, devices, passkeys] = await Promise.all([
    getPartnerState(),
    getMyName(),
    getT(),
    getLocale(),
    mySavedAppearance(user.id),
    getPalette(),
    listMyDevices(),
    countMyPasskeys(),
  ]);
  const R = t.settings.rows;
  const palette = look.palette ?? shown;
  return (
    <div className="sd-column mx-auto flex w-full max-w-2xl flex-col gap-4 lg:gap-3">
      <div className="flex flex-col gap-2.5">
        <div className="lg:hidden">
          <AccountBack label={t.settings.back} />
        </div>
        <FitLine className="text-large-title text-ink">{t.settings.title}</FitLine>
      </div>
      {myName.ok ? (
        <MyName name={myName.data} email={user.email} maxLength={appConfig.profile.nameMaxLength} />
      ) : (
        <Card>
          <CardRow label={<span dir="ltr">{user.email}</span>} />
        </Card>
      )}
      <Card>
        <AccountRow
          screen={APP_ROUTES.accountPartners}
          first
          icon={<Icon name="people" size={18} />}
          label={R.partners}
          value={partnerState.ok ? partnersStatus(partnerState.data.partners.map((p) => p.name), t) : undefined}
        />
        <AccountRow screen={APP_ROUTES.accountSetup} icon={<Icon name="checklist" size={18} />} label={t.home.finishSetup} />
      </Card>
      <Card>
        <AccountRow screen={APP_ROUTES.accountDevices} icon={<Icon name="mobile" size={18} />} label={R.myDevices} value={devices.ok ? devices.data.length : undefined} />
        <AccountRow screen={APP_ROUTES.accountPasskeys} icon={<Icon name="key" size={18} />} label={R.passkeys} value={passkeys ?? undefined} />
        <AccountRow screen={APP_ROUTES.accountDevice} icon={<Icon name="screen" size={18} />} label={R.thisDevice} />
      </Card>
      <Card>
        <AccountRow
          screen={APP_ROUTES.accountColorTheme}
          icon={<Icon name="palette" size={18} />}
          label={t.settings.colorTheme.title}
          valueShrinks
          value={
            <span className="flex items-center gap-1.5">
              <Swatch palette={palette} small />
              <span className="truncate">{t.settings.colorTheme.names[palette]}</span>
            </span>
          }
        />
        <AccountRow
          screen={APP_ROUTES.accountLanguage}
          icon={<Icon name="globe" size={18} />}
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
        <GuideRow icon={<Icon name="book" size={18} />} tile="grey" label={R.userGuide} />
        <CardRow href={ROUTES.privacy} icon={<Icon name="shield" size={18} />} tile="grey" label={R.privacy} />
        <CardRow href={ROUTES.terms} icon={<Icon name="document" size={18} />} tile="grey" label={R.terms} />
      </Card>
      <Card>
        <LogOutEverywhere />
        <DeleteMyAccount userId={user.id} patientsDbName={appConfig.patients.localDbName} keyDbName={appConfig.devices.localDbName} loginHref={`${ROUTES.login}?reason=deleted`} />
      </Card>
    </div>
  );
}

/** The Partners row's status: "None", "Lexie", "Lexie, Owen", or "3 partners". */
function partnersStatus(names: string[], t: Messages): string {
  if (names.length === 0) return t.settings.partnersNone;
  return names.length <= 2 ? names.join(", ") : t.settings.partnersCount(names.length);
}
