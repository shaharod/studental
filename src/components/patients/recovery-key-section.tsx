"use client";
/**
 * Account page, "Recovery key": shows my recovery key from THIS device's storage, on request.
 * The key never comes from the server (the server doesn't have it); a device that hasn't
 * joined sync yet has nothing to show.
 */
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/dialog";
import { openPatientStore } from "@/lib/patients/local-store";
import { RecoveryKeyBox } from "./recovery-key-box";

export function RecoveryKeySection({ dbName, userId }: { dbName: string; userId: string }) {
  // undefined = still reading, null = this device has no key.
  const [key, setKey] = useState<string | null>();
  const [shown, setShown] = useState(false);

  useEffect(() => {
    let cancelled = false;
    openPatientStore(dbName, userId)
      .then(async (s) => {
        const k = await s.getRecoveryKey();
        s.close();
        if (!cancelled) setKey(k);
      })
      .catch(() => !cancelled && setKey(null)); // e.g. a private browsing window
    return () => {
      cancelled = true;
    };
  }, [dbName, userId]);

  if (key === undefined) return null;
  return (
    <section className="flex flex-col gap-3">
      <h3 className="font-semibold">Recovery key</h3>
      {key === null ? (
        <p className="text-sm text-zinc-600 dark:text-zinc-400">
          This device doesn&apos;t have your recovery key. Turn on sync, or add this device, on the Patients page.
        </p>
      ) : shown ? (
        <>
          <RecoveryKeyBox recoveryKey={key} />
          <p className="text-xs text-zinc-600 dark:text-zinc-400">
            It unlocks your patient names on a new phone or computer. Don&apos;t share it.
          </p>
          <Button onClick={() => setShown(false)}>Hide my recovery key</Button>
        </>
      ) : (
        <Button onClick={() => setShown(true)}>Show my recovery key</Button>
      )}
    </section>
  );
}
