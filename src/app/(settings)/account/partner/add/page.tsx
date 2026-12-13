import { redirect } from "next/navigation";
import { InviteLink } from "@/components/partners/invite-link";
import { SettingsHeader } from "@/components/settings/settings-parts";
import { appConfig } from "@/config/app.config";
import { APP_ROUTES, SETTINGS_FROM, accountScreenRoute, settingsFrom } from "@/lib/app-routes";
import { requireUser } from "@/server/auth/session";
import { getPartnerState } from "@/server/partners/actions";

// Account Settings → Partner → Add a Partner: a one-time invite link to send.
export default async function AddPartnerPage({ searchParams }: PageProps<"/account/partner/add">) {
  await requireUser();
  const from = settingsFrom((await searchParams)[SETTINGS_FROM]);
  const partnerHref = accountScreenRoute(APP_ROUTES.accountPartner, from);
  const state = await getPartnerState();
  if (state.ok && state.data.partner) redirect(partnerHref);
  return (
    <div className="flex max-w-md flex-col gap-4">
      <SettingsHeader backHref={partnerHref} backLabel="Partner" title="Add a Partner" />
      <InviteLink joinCheckSec={appConfig.invite.joinCheckSec} partnerHref={partnerHref} />
    </div>
  );
}
