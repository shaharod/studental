"use client";
/**
 * Remove (a red trash can, next to a partner on the Partners list) → a window that says what happens, then removes.
 * Nothing done together disappears: past appointments stay in both histories; each upcoming
 * appointment together stays with its main, without the other person.
 */
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { RowIconButton } from "@/components/settings/settings-parts";
import { Button, Dialog } from "@/components/ui/dialog";
import { Icon } from "@/components/ui/icons";
import { removePartner, upcomingWithPartner } from "@/server/partners/actions";
import { useT } from "@/lib/i18n/client";

export function RemovePartner({ partnerId, partnerName }: { partnerId: string; partnerName: string }) {
  const router = useRouter();
  const t = useT();
  const P = t.settings.partners;
  const [open, setOpen] = useState(false);
  const [upcoming, setUpcoming] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    let live = true;
    upcomingWithPartner(partnerId).then((r) => live && setUpcoming(r.ok ? r.data : 0));
    return () => {
      live = false;
    };
  }, [open, partnerId]);

  async function remove() {
    setBusy(true);
    setError(null);
    const r = await removePartner(partnerId);
    setBusy(false);
    if (!r.ok) return setError(r.error);
    setOpen(false);
    router.refresh();
  }

  const title = P.removeTitle(partnerName);
  return (
    <>
      <RowIconButton label={P.removeLabel(partnerName)} danger onClick={() => setOpen(true)}>
        <Icon name="personMinus" size={16} />
      </RowIconButton>
      {open && (
        <Dialog title={title} onClose={() => !busy && setOpen(false)} narrow>
          <div className="flex flex-col gap-3 text-subhead text-ink">
            <p>{P.removeBody(partnerName)}</p>
            <ul className="list-disc space-y-1 ps-5 text-ink-2">
              <li>{P.removePast}</li>
              {upcoming !== null && upcoming > 0 && (
                <li>{P.removeUpcoming(upcoming)}</li>
              )}
              <li>{P.removeKeep}</li>
            </ul>
            {error && <p role="alert" className="text-danger">{error}</p>}
            <div className="mt-2 flex justify-end gap-2">
              <Button variant="plain" onClick={() => setOpen(false)} disabled={busy}>{t.common.cancel}</Button>
              <Button variant="destructive" onClick={remove} disabled={busy || upcoming === null}>{P.remove}</Button>
            </div>
          </div>
        </Dialog>
      )}
    </>
  );
}
