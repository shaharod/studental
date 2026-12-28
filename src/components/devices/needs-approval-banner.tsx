"use client";
/**
 * Shown on Home and My Patients while patient names can't be opened on this device (Revision 4):
 *   - it isn't added yet: names show as codes until a device I already use approves this one;
 *   - something went wrong with its key: says what. Only when the key itself can't be used (canReset, never
 *     for e.g. a lost connection) it offers "Set Up This Device Again", because that forgets the key.
 */
import Link from "next/link";
import { useState } from "react";
import { useDeviceKey } from "@/components/devices/device-key";
import { NeedsInternetNote, useNeedsInternet } from "@/components/offline/needs-internet";
import { Button, Dialog } from "@/components/ui/dialog";

const BOX = "flex flex-wrap items-center gap-x-3 gap-y-2 rounded-lg border border-zinc-300 bg-zinc-50 px-3 py-2 text-sm dark:border-zinc-700 dark:bg-zinc-900";

export function NeedsApprovalBanner({ addHref }: { addHref: string }) {
  const { status } = useDeviceKey();
  if (status.kind === "error") return <KeyErrorNote message={status.message} canReset={status.canReset === true} />;
  if (status.kind !== "needsApproval") return null;
  return (
    <div role="note" className={BOX}>
      <p className="flex-1">Patient names are locked on this device. Add this device to see them.</p>
      <Link href={addHref} className="rounded-lg bg-zinc-900 px-3 py-1.5 text-sm font-medium text-white dark:bg-zinc-100 dark:text-zinc-900">
        Add This Device
      </Link>
    </div>
  );
}

function KeyErrorNote({ message, canReset }: { message: string; canReset: boolean }) {
  const { resetThisDevice } = useDeviceKey();
  const { guard } = useNeedsInternet();
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function confirm() {
    setBusy(true);
    setError(null);
    try {
      await resetThisDevice(); // reloads the page
    } catch {
      setBusy(false);
      setError("Something went wrong. Please try again.");
    }
  }

  return (
    <div role="note" aria-label="Problem with this device" className={BOX}>
      <p className="min-w-48 flex-1">{message}</p>
      {canReset && <Button size="small" onClick={() => setAsking(true)}>Set Up This Device Again</Button>}
      {asking && (
        <Dialog title="Set Up This Device Again?" onClose={() => !busy && setAsking(false)} narrow>
          <div className="flex flex-col gap-3 text-sm">
            <p>This device forgets its keys. Then add it again from another device, or Start Over.</p>
            <p className="font-medium">If this is your only device, the patient names saved before are lost.</p>
            {error && <p role="alert" className="text-red-700 dark:text-red-300">{error}</p>}
            <div className="mt-2 flex justify-end gap-2">
              <Button onClick={() => setAsking(false)} disabled={busy}>Cancel</Button>
              <Button variant="danger" onClick={confirm} {...guard("Set Up Again", busy)}>Set Up Again</Button>
            </div>
            <NeedsInternetNote className="text-end" />
          </div>
        </Dialog>
      )}
    </div>
  );
}
