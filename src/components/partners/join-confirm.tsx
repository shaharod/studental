"use client";
/** "Add <name> as a Partner?" with Join and Cancel. After joining: the Partners screen. */
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/dialog";
import { joinPartner } from "@/server/partners/actions";

export function JoinConfirm({ token, inviterName, doneHref, cancelHref }: {
  token: string;
  inviterName: string;
  doneHref: string;
  cancelHref: string;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function join() {
    setBusy(true);
    setError(null);
    const r = await joinPartner(token);
    if (!r.ok) {
      setBusy(false);
      return setError(r.error);
    }
    router.replace(doneHref);
  }

  return (
    <div className="flex flex-col gap-3">
      <ul className="list-disc space-y-1 ps-5 text-sm text-zinc-700 dark:text-zinc-300">
        <li>You&apos;ll see the open slots you share with {inviterName} and can book appointments together.</li>
        <li>You each keep your own calendar; nothing moves.</li>
        <li>Your patients stay yours: {inviterName} sees only codes, on appointments you share.</li>
      </ul>
      {error && <p role="alert" className="text-sm text-red-700 dark:text-red-300">{error}</p>}
      <div className="flex gap-2">
        <Button variant="primary" size="small" onClick={join} disabled={busy}>Join</Button>
        <Button size="small" onClick={() => router.replace(cancelHref)} disabled={busy}>Cancel</Button>
      </div>
    </div>
  );
}
