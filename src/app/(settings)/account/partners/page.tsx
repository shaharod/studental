import { RemovePartner } from "@/components/partners/remove-partner";
import { SettingsHeader, SettingsList, SettingsRow } from "@/components/settings/settings-parts";
import { appConfig } from "@/config/app.config";
import { APP_ROUTES, SETTINGS_FROM, accountScreenRoute, accountSettingsRoute, settingsFrom } from "@/lib/app-routes";
import { formatDay } from "@/lib/calendar/time";
import { requireUser } from "@/server/auth/session";
import { getPartnerState } from "@/server/partners/actions";

// Account Settings → Partners: my partners (none, one or several), each with Remove,
// then Add a Partner / Join a Partner (while I have fewer than the most allowed).
export default async function AccountPartnersPage({ searchParams }: PageProps<"/account/partners">) {
  await requireUser();
  const from = settingsFrom((await searchParams)[SETTINGS_FROM]);
  const state = await getPartnerState();
  const partners = state.ok ? state.data.partners : [];
  const full = partners.length >= appConfig.partners.max;
  const { timeZone } = appConfig.calendar;
  const locale = appConfig.i18n.formatLocale[appConfig.i18n.defaultLocale];
  const now = new Date().toISOString();

  return (
    <div className="flex max-w-md flex-col gap-4">
      <SettingsHeader backHref={accountSettingsRoute(from)} backLabel="Account Settings" title="Partners" />
      {!state.ok && <p role="alert" className="text-sm text-red-700 dark:text-red-300">{state.error}</p>}
      {state.ok && (
        <>
          <p className="text-sm text-zinc-600 dark:text-zinc-400">
            Partners see the open slots you share and book appointments with you. Your patients stay yours: a partner
            sees only codes, on appointments you share.
          </p>
          {partners.length > 0 && (
            <ul aria-label="My partners" className="divide-y divide-zinc-200 border-y border-zinc-200 dark:divide-zinc-800 dark:border-zinc-800">
              {partners.map((p) => (
                <li key={p.id} className="flex items-center gap-3 py-3">
                  <div className="flex flex-1 flex-col">
                    <span className="text-sm font-medium">{p.fullName}</span>
                    <span className="text-xs text-zinc-500 dark:text-zinc-400">
                      Partners since {formatDay(p.since, now, timeZone, locale)}
                    </span>
                  </div>
                  <RemovePartner partnerId={p.id} partnerName={p.name} />
                </li>
              ))}
            </ul>
          )}
          {full ? (
            <p className="text-sm text-zinc-600 dark:text-zinc-400">
              You have the most partners allowed ({appConfig.partners.max}). To add someone new, remove a partner first.
            </p>
          ) : (
            <SettingsList>
              <SettingsRow href={accountScreenRoute(APP_ROUTES.accountPartnersAdd, from)} label="Add a Partner" />
              <SettingsRow href={accountScreenRoute(APP_ROUTES.accountPartnersJoin, from)} label="Join a Partner" />
            </SettingsList>
          )}
        </>
      )}
    </div>
  );
}
