"use client";
/** "Add <name> as a Partner?" with Join and Cancel. After joining: the Partners screen. */
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/dialog";
import { joinPartner } from "@/server/partners/actions";
import { useT } from "@/lib/i18n/client";

export function JoinConfirm({ token, inviterName, doneHref, cancelHref }: {
  token: string;
  inviterName: string;
  doneHref: string;
  cancelHref: string;
}) {
  const router = useRouter();
  const t = useT();
  const P = t.settings.partners;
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
    <Card className="flex flex-col gap-4 p-4">
      <ul className="list-disc space-y-1 ps-5 text-subhead text-ink-2">
        <li>{P.confirm1(inviterName)}</li>
        <li>{P.confirm2}</li>
        <li>{P.confirm3(inviterName)}</li>
      </ul>
      {error && <p role="alert" className="text-subhead text-danger">{error}</p>}
      <div className="flex gap-2">
        <Button variant="filled" size="small" onClick={join} disabled={busy}>{P.joinButton}</Button>
        <Button variant="tinted" size="small" onClick={() => router.replace(cancelHref)} disabled={busy}>{t.common.cancel}</Button>
      </div>
    </Card>
  );
}
