import { RemovePartner } from "@/components/partners/remove-partner";
import { SettingsHeader, SettingsList, SettingsRow } from "@/components/settings/settings-parts";
import { appConfig } from "@/config/app.config";
import { APP_ROUTES, SETTINGS_FROM, accountScreenRoute, accountSettingsRoute, settingsFrom } from "@/lib/app-routes";
import { formatDay } from "@/lib/calendar/time";
import { requireUser } from "@/server/auth/session";
import { getPartnerState } from "@/server/partners/actions";

// Account Settings → Partner: my partner (and Remove), or, without one, Add a Partner / Join a Partner.
export default async function AccountPartnerPage({ searchParams }: PageProps<"/account/partner">) {
  await requireUser();
  const from = settingsFrom((await searchParams)[SETTINGS_FROM]);
  const state = await getPartnerState();
  const partner = state.ok ? state.data.partner : null;
  const { timeZone } = appConfig.calendar;
  const locale = appConfig.i18n.formatLocale[appConfig.i18n.defaultLocale];

  return (
    <div className="flex max-w-md flex-col gap-4">
      <SettingsHeader backHref={accountSettingsRoute(from)} backLabel="Account Settings" title="Partner" />
      {!state.ok && <p role="alert" className="text-sm text-red-700 dark:text-red-300">{state.error}</p>}
      {partner ? (
        <>
          <div className="flex flex-col gap-1">
            <p className="text-lg font-semibold">{partner.fullName}</p>
            <p className="text-sm text-zinc-600 dark:text-zinc-400">
              Partners since {formatDay(partner.since, new Date().toISOString(), timeZone, locale)}. You share free time
              and appointments; your patients stay yours.
            </p>
          </div>
          <RemovePartner partnerName={partner.name} />
        </>
      ) : (
        state.ok && (
          <>
            <p className="text-sm text-zinc-600 dark:text-zinc-400">
              Share your free time and appointments with your clinic partner. Your patients stay yours: your partner
              sees only codes, on appointments you share.
            </p>
            <SettingsList>
              <SettingsRow href={accountScreenRoute(APP_ROUTES.accountPartnerAdd, from)} label="Add a Partner" />
              <SettingsRow href={accountScreenRoute(APP_ROUTES.accountPartnerJoin, from)} label="Join a Partner" />
            </SettingsList>
          </>
        )
      )}
    </div>
  );
}
