"use client";
/**
 * The short status on Account Settings' "Sync Across My Devices" row:
 * "✓ On" (this device has my recovery key), "Not on this device" (sync is on for my account, but this
 * device has no key yet), or "Off". Reads the key from this device only; asks the server only whether sync is on.
 */
import { useEffect, useState } from "react";
import { openPatientStore } from "@/lib/patients/local-store";
import { getPatientSync } from "@/server/patients/sync-actions";

export function SyncStatus({ dbName, userId }: { dbName: string; userId: string }) {
  const [status, setStatus] = useState<string>();

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const key = await openPatientStore(dbName, userId)
        .then(async (store) => {
          const k = await store.getRecoveryKey();
          store.close();
          return k;
        })
        .catch(() => null); // e.g. a private browsing window
      if (key) return "✓ On";
      const r = await getPatientSync();
      return r.ok && r.data.on ? "Not on this device" : "Off";
    })().then((s) => !cancelled && setStatus(s));
    return () => {
      cancelled = true;
    };
  }, [dbName, userId]);

  return <>{status}</>;
}
