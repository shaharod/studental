import { redirect } from "next/navigation";
import { InviteLink } from "@/components/partners/invite-link";
import { SettingsPage } from "@/components/settings/settings-parts";
import { appConfig } from "@/config/app.config";
import { APP_ROUTES, SETTINGS_FROM, accountScreenRoute, settingsFrom } from "@/lib/app-routes";
import { requireUser } from "@/server/auth/session";
import { getPartnerState } from "@/server/partners/actions";
import { getT } from "@/lib/i18n/server";

// Account Settings → Partners → Add a Partner: a one-time invite link to send.
export default async function AddPartnerPage({ searchParams }: PageProps<"/account/partners/add">) {
  await requireUser();
  const from = settingsFrom((await searchParams)[SETTINGS_FROM]);
  const partnersHref = accountScreenRoute(APP_ROUTES.accountPartners, from);
  const [state, t] = await Promise.all([getPartnerState(), getT()]);
  if (state.ok && state.data.partners.length >= appConfig.partners.max) redirect(partnersHref);
  return (
    <SettingsPage back={{ href: partnersHref, label: t.settings.partners.title }} title={t.settings.partners.add}>
      <InviteLink
        joinCheckSec={appConfig.invite.joinCheckSec}
        partnersHref={partnersHref}
        knownPartnerIds={state.ok ? state.data.partners.map((p) => p.id) : []}
      />
    </SettingsPage>
  );
}
