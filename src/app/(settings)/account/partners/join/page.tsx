import { redirect } from "next/navigation";
import { PasteInvite } from "@/components/partners/paste-invite";
import { SettingsPage } from "@/components/settings/settings-parts";
import { appConfig } from "@/config/app.config";
import { APP_ROUTES, SETTINGS_FROM, accountScreenRoute, settingsFrom } from "@/lib/app-routes";
import { requireUser } from "@/server/auth/session";
import { getPartnerState } from "@/server/partners/actions";
import { getT } from "@/lib/i18n/server";

// Account Settings → Partners → Join a Partner: paste the link my partner sent.
export default async function JoinPartnerPage({ searchParams }: PageProps<"/account/partners/join">) {
  await requireUser();
  const from = settingsFrom((await searchParams)[SETTINGS_FROM]);
  const partnersHref = accountScreenRoute(APP_ROUTES.accountPartners, from);
  const [state, t] = await Promise.all([getPartnerState(), getT()]);
  if (state.ok && state.data.partners.length >= appConfig.partners.max) redirect(partnersHref);
  return (
    <SettingsPage back={{ href: partnersHref, label: t.settings.partners.title }} title={t.settings.partners.join}>
      <PasteInvite />
    </SettingsPage>
  );
}
