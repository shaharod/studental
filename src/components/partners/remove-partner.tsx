"use client";
/**
 * "Remove <partner> as Partner" (red text) → a window that says what happens, then removes.
 * Nothing done together disappears: past appointments stay in both histories; each upcoming
 * appointment together stays with its main, without the other person.
 */
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Button, Dialog } from "@/components/ui/dialog";
import { removePartner, upcomingWithPartner } from "@/server/partners/actions";

export function RemovePartner({ partnerName }: { partnerName: string }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [upcoming, setUpcoming] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    let live = true;
    upcomingWithPartner().then((r) => live && setUpcoming(r.ok ? r.data : 0));
    return () => {
      live = false;
    };
  }, [open]);

  async function remove() {
    setBusy(true);
    setError(null);
    const r = await removePartner();
    setBusy(false);
    if (!r.ok) return setError(r.error);
    setOpen(false);
    router.refresh();
  }

  const title = `Remove ${partnerName} as Partner?`;
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="mt-2 self-start text-sm font-medium text-red-700 hover:underline dark:text-red-300"
      >
        Remove {partnerName} as Partner
      </button>
      {open && (
        <Dialog title={title} onClose={() => !busy && setOpen(false)} narrow>
          <div className="flex flex-col gap-3 text-sm">
            <p>You&apos;ll stop sharing free time and appointments.</p>
            <ul className="list-disc space-y-1 ps-5 text-zinc-700 dark:text-zinc-300">
              <li>Past appointments stay in both your histories.</li>
              {upcoming !== null && upcoming > 0 && (
                <li>
                  {upcoming === 1 ? "1 upcoming appointment" : `${upcoming} upcoming appointments`} together: each stays
                  with its main, without the other person.
                </li>
              )}
              <li>You both keep your own free time and patients.</li>
            </ul>
            {error && <p role="alert" className="text-red-700 dark:text-red-300">{error}</p>}
            <div className="mt-2 flex justify-end gap-2">
              <Button onClick={() => setOpen(false)} disabled={busy}>Cancel</Button>
              <Button variant="danger" onClick={remove} disabled={busy || upcoming === null}>Remove</Button>
            </div>
          </div>
        </Dialog>
      )}
    </>
  );
}
