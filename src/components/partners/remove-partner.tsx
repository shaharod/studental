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
import { TrashIcon } from "@/components/ui/icons";
import { removePartner, upcomingWithPartner } from "@/server/partners/actions";

export function RemovePartner({ partnerId, partnerName }: { partnerId: string; partnerName: string }) {
  const router = useRouter();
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

  const title = `Remove ${partnerName} as Partner?`;
  return (
    <>
      <RowIconButton label={`Remove ${partnerName} as Partner`} danger onClick={() => setOpen(true)}>
        <TrashIcon />
      </RowIconButton>
      {open && (
        <Dialog title={title} onClose={() => !busy && setOpen(false)} narrow>
          <div className="flex flex-col gap-3 text-subhead text-ink">
            <p>You&apos;ll stop sharing open slots and appointments with {partnerName}.</p>
            <ul className="list-disc space-y-1 ps-5 text-ink-2">
              <li>Past appointments stay in both your histories.</li>
              {upcoming !== null && upcoming > 0 && (
                <li>
                  {upcoming === 1 ? "1 upcoming appointment" : `${upcoming} upcoming appointments`} together: the
                  main keeps each one; the other person is taken off it.
                </li>
              )}
              <li>You both keep your own open slots and patients.</li>
            </ul>
            {error && <p role="alert" className="text-danger">{error}</p>}
            <div className="mt-2 flex justify-end gap-2">
              <Button variant="plain" onClick={() => setOpen(false)} disabled={busy}>Cancel</Button>
              <Button variant="destructive" onClick={remove} disabled={busy || upcoming === null}>Remove</Button>
            </div>
          </div>
        </Dialog>
      )}
    </>
  );
}
