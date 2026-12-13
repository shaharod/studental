import { redirect } from "next/navigation";
import { PasteInvite } from "@/components/partners/paste-invite";
import { SettingsHeader } from "@/components/settings/settings-parts";
import { APP_ROUTES, SETTINGS_FROM, accountScreenRoute, settingsFrom } from "@/lib/app-routes";
import { requireUser } from "@/server/auth/session";
import { getPartnerState } from "@/server/partners/actions";

// Account Settings → Partner → Join a Partner: paste the link my partner sent.
export default async function JoinPartnerPage({ searchParams }: PageProps<"/account/partner/join">) {
  await requireUser();
  const from = settingsFrom((await searchParams)[SETTINGS_FROM]);
  const partnerHref = accountScreenRoute(APP_ROUTES.accountPartner, from);
  const state = await getPartnerState();
  if (state.ok && state.data.partner) redirect(partnerHref);
  return (
    <div className="flex max-w-md flex-col gap-4">
      <SettingsHeader backHref={partnerHref} backLabel="Partner" title="Join a Partner" />
      <PasteInvite />
    </div>
  );
}
