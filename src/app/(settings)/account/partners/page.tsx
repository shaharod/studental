import { RemovePartner } from "@/components/partners/remove-partner";
import { Card, CardRow } from "@/components/ui/card";
import { ItemRow, SettingsError, SettingsPage, SettingsText } from "@/components/settings/settings-parts";
import { appConfig } from "@/config/app.config";
import { APP_ROUTES, SETTINGS_FROM, accountScreenRoute, accountSettingsRoute, settingsFrom } from "@/lib/app-routes";
import { formatDay } from "@/lib/calendar/time";
import { requireUser } from "@/server/auth/session";
import { getPartnerState } from "@/server/partners/actions";
import { formatLocaleOf, getLocale } from "@/lib/i18n/server";

// Account Settings → Partners: my partners (none, one or several), each with Remove,
// then Add a Partner / Join a Partner (while I have fewer than the most allowed).
export default async function AccountPartnersPage({ searchParams }: PageProps<"/account/partners">) {
  await requireUser();
  const from = settingsFrom((await searchParams)[SETTINGS_FROM]);
  const state = await getPartnerState();
  const partners = state.ok ? state.data.partners : [];
  const full = partners.length >= appConfig.partners.max;
  const { timeZone } = appConfig.calendar;
  const locale = formatLocaleOf(await getLocale());
  const now = new Date().toISOString();

  return (
    <SettingsPage back={{ href: accountSettingsRoute(from), label: "Account Settings" }} title="Partners">
      {!state.ok && <SettingsError inset>{state.error}</SettingsError>}
      {state.ok && (
        <>
          <SettingsText>
            Partners see the open slots you share and book appointments with you. Your patients stay yours: a partner
            sees only codes, on appointments you share.
          </SettingsText>
          {partners.length > 0 && (
            <Card>
              <ul aria-label="My partners">
                {partners.map((p) => (
                  <ItemRow key={p.id} name={p.fullName} detail={`Partners since ${formatDay(p.since, now, timeZone, locale)}`}>
                    <RemovePartner partnerId={p.id} partnerName={p.name} />
                  </ItemRow>
                ))}
              </ul>
            </Card>
          )}
          {full ? (
            <SettingsText>
              You have the most partners allowed ({appConfig.partners.max}). To add someone new, remove a partner first.
            </SettingsText>
          ) : (
            <Card>
              <CardRow href={accountScreenRoute(APP_ROUTES.accountPartnersAdd, from)} label="Add a Partner" />
              <CardRow href={accountScreenRoute(APP_ROUTES.accountPartnersJoin, from)} label="Join a Partner" />
            </Card>
          )}
        </>
      )}
    </SettingsPage>
  );
}
