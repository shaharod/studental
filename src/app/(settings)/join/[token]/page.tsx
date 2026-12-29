import Link from "next/link";
import { JoinConfirm } from "@/components/partners/join-confirm";
import { SettingsPage } from "@/components/settings/settings-parts";
import { buttonClass } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { APP_ROUTES } from "@/lib/app-routes";
import { requireUser } from "@/server/auth/session";
import { getInviteInfo, type InviteStatus } from "@/server/partners/actions";

// Where an invite link leads (/join/<token>): "Add <name> as a Partner?", or why the link doesn't work.
// Logged-out visitors are sent to login first and come back here (src/proxy.ts).
export default async function JoinPage({ params }: PageProps<"/join/[token]">) {
  await requireUser();
  const { token } = await params;
  const info = await getInviteInfo(token);
  const name = info.ok ? (info.data.inviterName ?? "Your partner") : "";

  const problems: Record<Exclude<InviteStatus, "ok">, string> = {
    invalid: "This invite link isn't valid. Check that you copied the whole link.",
    used: "This invite link was already used. Ask your partner for a new one.",
    expired: "This invite link has expired. Ask your partner for a new one.",
    own: "This is your own invite link. Send it to your partner.",
    already: `You and ${name} are already partners.`,
    has_partner: "You have the most partners allowed. To add someone new, remove a partner first (Account Settings → Partners).",
    full: `${name} has the most partners allowed.`,
  };

  return info.ok && info.data.status === "ok" ? (
    <SettingsPage title={`Add ${name} as a Partner?`}>
      <JoinConfirm token={token} inviterName={name} doneHref={APP_ROUTES.accountPartners} cancelHref={APP_ROUTES.home} />
    </SettingsPage>
  ) : (
    <SettingsPage title="Invite Link">
      <Card className="flex flex-col gap-4 p-4">
        <p role="alert" className="text-body text-ink">{info.ok ? problems[info.data.status as Exclude<InviteStatus, "ok">] : info.error}</p>
        <Link href={APP_ROUTES.home} className={buttonClass("tinted", "small")}>Go to Home</Link>
      </Card>
    </SettingsPage>
  );
}
