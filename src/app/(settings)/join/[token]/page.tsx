import Link from "next/link";
import { JoinConfirm } from "@/components/partners/join-confirm";
import { SettingsPage } from "@/components/settings/settings-parts";
import { buttonClass } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { APP_ROUTES } from "@/lib/app-routes";
import { requireUser } from "@/server/auth/session";
import { getInviteInfo, type InviteStatus } from "@/server/partners/actions";
import { getT } from "@/lib/i18n/server";

// Where an invite link leads (/join/<token>): "Add <name> as a Partner?", or why the link doesn't work.
// Logged-out visitors are sent to login first and come back here (src/proxy.ts).
export default async function JoinPage({ params }: PageProps<"/join/[token]">) {
  await requireUser();
  const { token } = await params;
  const [info, t] = await Promise.all([getInviteInfo(token), getT()]);
  const P = t.settings.partners;
  const name = info.ok ? (info.data.inviterName ?? P.yourPartner) : "";

  const problems: Record<Exclude<InviteStatus, "ok">, string> = {
    invalid: P.problems.invalid,
    used: P.problems.used,
    expired: P.problems.expired,
    own: P.problems.own,
    already: P.problems.already(name),
    has_partner: P.problems.hasPartner,
    full: P.problems.full(name),
  };

  return info.ok && info.data.status === "ok" ? (
    <SettingsPage title={P.confirmTitle(name)}>
      <JoinConfirm token={token} inviterName={name} doneHref={APP_ROUTES.accountPartners} cancelHref={APP_ROUTES.home} />
    </SettingsPage>
  ) : (
    <SettingsPage title={P.inviteTitle}>
      <Card className="flex flex-col gap-4 p-4">
        <p role="alert" className="text-body text-ink">{info.ok ? problems[info.data.status as Exclude<InviteStatus, "ok">] : info.error}</p>
        <Link href={APP_ROUTES.home} className={buttonClass("tinted", "small")}>{P.goHome}</Link>
      </Card>
    </SettingsPage>
  );
}
