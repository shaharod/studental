import Link from "next/link";
import { JoinConfirm } from "@/components/partners/join-confirm";
import { APP_ROUTES } from "@/lib/app-routes";
import { requireUser } from "@/server/auth/session";
import { getInviteInfo, type InviteStatus } from "@/server/partners/actions";

// Where an invite link leads (/join/<token>): "Join <name>'s Calendar?", or why the link doesn't work.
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
    has_partner: "You have the most partners allowed. To add someone new, remove a partner first (Account Settings → Partner).",
    full: `${name} has the most partners allowed.`,
  };

  return (
    <div className="flex max-w-md flex-col gap-4">
      {info.ok && info.data.status === "ok" ? (
        <>
          <h2 className="text-xl font-semibold">Join {name}&apos;s Calendar?</h2>
          <JoinConfirm token={token} inviterName={name} doneHref={APP_ROUTES.accountPartner} cancelHref={APP_ROUTES.home} />
        </>
      ) : (
        <>
          <h2 className="text-xl font-semibold">Invite Link</h2>
          <p role="alert" className="text-sm">{info.ok ? problems[info.data.status as Exclude<InviteStatus, "ok">] : info.error}</p>
          <Link href={APP_ROUTES.home} className="self-start text-sm underline">Go to Home</Link>
        </>
      )}
    </div>
  );
}
