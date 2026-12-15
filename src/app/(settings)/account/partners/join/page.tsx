import { redirect } from "next/navigation";
import { PasteInvite } from "@/components/partners/paste-invite";
import { SettingsHeader } from "@/components/settings/settings-parts";
import { appConfig } from "@/config/app.config";
import { APP_ROUTES, SETTINGS_FROM, accountScreenRoute, settingsFrom } from "@/lib/app-routes";
import { requireUser } from "@/server/auth/session";
import { getPartnerState } from "@/server/partners/actions";

// Account Settings → Partners → Join a Partner: paste the link my partner sent.
export default async function JoinPartnerPage({ searchParams }: PageProps<"/account/partners/join">) {
  await requireUser();
  const from = settingsFrom((await searchParams)[SETTINGS_FROM]);
  const partnersHref = accountScreenRoute(APP_ROUTES.accountPartners, from);
  const state = await getPartnerState();
  if (state.ok && state.data.partners.length >= appConfig.partners.max) redirect(partnersHref);
  return (
    <div className="flex max-w-md flex-col gap-4">
      <SettingsHeader backHref={partnersHref} backLabel="Partners" title="Join a Partner" />
      <PasteInvite />
    </div>
  );
}
