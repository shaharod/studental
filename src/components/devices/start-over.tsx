"use client";
/**
 * Start Over (Revision 4 step 3): for someone whose every device is gone. This device (still waiting for
 * approval) gets a new data key and becomes the only device. Names saved before can't be opened by anyone
 * any more, so they're deleted. Asks once more in a window before doing it.
 */
import Link from "next/link";
import { useState } from "react";
import { useDeviceKey } from "@/components/devices/device-key";
import { NeedsInternetNote, useNeedsInternet } from "@/components/offline/needs-internet";
import { Button, Dialog } from "@/components/ui/dialog";
import { CheckIcon } from "@/components/ui/icons";

const SOMETHING_WRONG = "Something went wrong. Please try again.";

export function StartOver({ doneHref }: { doneHref: string }) {
  const { status, startOver } = useDeviceKey();
  const { guard } = useNeedsInternet();
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function confirm() {
    setBusy(true);
    setError(null);
    const r = await startOver().catch(() => ({ ok: false as const, error: SOMETHING_WRONG }));
    setBusy(false);
    if (!r.ok) return setError(r.error);
    setAsking(false);
    setDone(true);
  }

  if (done) {
    return (
      <div className="flex flex-col gap-3">
        <p role="status" className="flex items-center gap-2 text-lg font-semibold">
          This device is set up <CheckIcon />
        </p>
        <p className="text-sm text-zinc-600 dark:text-zinc-400">Patient names you add from now on are saved.</p>
        <Link href={doneHref} className="self-start text-sm underline">Done</Link>
      </div>
    );
  }
  // `busy`: the device turns "ready" a moment before startOver() answers; keep the window until then.
  if (!busy) {
    if (status.kind === "loading") return <p className="text-sm text-zinc-500 dark:text-zinc-400">Loading…</p>;
    if (status.kind === "ready") return <p className="text-sm text-zinc-600 dark:text-zinc-400">This device is already added.</p>;
    if (status.kind !== "needsApproval") {
      return <p role="alert" className="text-sm text-red-700 dark:text-red-300">{status.kind === "error" ? status.message : "This device was removed."}</p>;
    }
  }

  return (
    <div className="flex flex-col gap-4 text-sm">
      <p>
        Only do this if you no longer have any device you used before. If you still have one, go back and approve this device from it.
      </p>
      <ul className="flex list-disc flex-col gap-2 ps-5 text-zinc-600 dark:text-zinc-400">
        <li>Patient names and phone numbers saved before can&apos;t be opened any more, and are deleted for good.</li>
        <li>Patient codes, appointments, procedures and courses stay.</li>
        <li>Every other device is removed and logged out.</li>
        <li>This device becomes your only device.</li>
      </ul>
      <Button variant="danger" size="small" onClick={() => setAsking(true)} {...guard("Start Over")}>Start Over</Button>
      <NeedsInternetNote />
      {asking && (
        <Dialog title="Start Over?" onClose={() => !busy && setAsking(false)} narrow>
          <div className="flex flex-col gap-3">
            <p>Your saved patient names and phone numbers are deleted for good. This can&apos;t be undone.</p>
            {error && <p role="alert" className="text-red-700 dark:text-red-300">{error}</p>}
            <div className="mt-2 flex justify-end gap-2">
              <Button onClick={() => setAsking(false)} disabled={busy}>Cancel</Button>
              <Button variant="danger" onClick={confirm} {...guard("Start Over", busy)}>Start Over</Button>
            </div>
            <NeedsInternetNote className="text-end" />
          </div>
        </Dialog>
      )}
    </div>
  );
}
