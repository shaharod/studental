"use client";
/**
 * React hook for the patient list stored on THIS device (see lib/patients/local-store.ts).
 *
 * Sync (Revision 3): once sync is on on this device, every change is also sent to the
 * server LOCKED with my recovery key (lib/patients/sync-crypto.ts). Names and phones are
 * never sent readable. If sending fails, the change is still saved here.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { mergePatients, type LocalPatient } from "@/lib/patients/backup";
import { openPatientStore, type PatientStore } from "@/lib/patients/local-store";
import {
  deriveLockKey,
  lockDetails,
  makeKeyCheck,
  parseRecoveryKey,
  type RecoveryKeyFormat,
} from "@/lib/patients/sync-crypto";
import { removePatientDetails, savePatientDetails, startPatientSync } from "@/server/patients/sync-actions";

export function useLocalPatients(dbName: string, userId: string, keyFormat: RecoveryKeyFormat) {
  const store = useRef<PatientStore | null>(null);
  const lockKey = useRef<CryptoKey | null>(null);
  const [patients, setPatients] = useState<LocalPatient[]>([]);
  const [ready, setReady] = useState(false);
  const [unavailable, setUnavailable] = useState(false);
  /** Sync is set up on this device (it has my recovery key). */
  const [syncOnHere, setSyncOnHere] = useState(false);
  /** The last sync problem, if sending a change failed (the change is still saved here). */
  const [syncError, setSyncError] = useState<string>();

  useEffect(() => {
    let cancelled = false;
    openPatientStore(dbName, userId)
      .then(async (s) => {
        if (cancelled) return s.close();
        store.current = s;
        const keyText = await s.getRecoveryKey();
        const bytes = keyText ? parseRecoveryKey(keyText, keyFormat) : null;
        if (bytes) {
          lockKey.current = await deriveLockKey(bytes);
          setSyncOnHere(true);
        }
        setPatients(await s.all());
        setReady(true);
      })
      .catch(() => !cancelled && setUnavailable(true)); // e.g. a private browsing window
    return () => {
      cancelled = true;
      store.current?.close();
      store.current = null;
      lockKey.current = null;
    };
  }, [dbName, userId, keyFormat]);

  const refresh = useCallback(async () => {
    if (store.current) setPatients(await store.current.all());
  }, []);

  /** Sends these patients to the server, locked (only when sync is on here). */
  const upload = useCallback(async (list: LocalPatient[]) => {
    const key = lockKey.current;
    if (!key || list.length === 0) return;
    const rows = await Promise.all(
      list.map(async (p) => ({
        patientId: p.patientId,
        locked: await lockDetails(key, p.patientId, { name: p.name, phone: p.phone, updatedAt: p.updatedAt }),
      })),
    );
    const result = await savePatientDetails(rows);
    setSyncError(result.ok ? undefined : result.error);
  }, []);

  const save = useCallback(
    async (p: Omit<LocalPatient, "updatedAt">) => {
      const saved = { ...p, name: p.name.trim(), phone: p.phone.trim(), updatedAt: Date.now() };
      await store.current?.put(saved);
      await refresh();
      await upload([saved]);
    },
    [refresh, upload],
  );

  const remove = useCallback(
    async (patientId: string) => {
      await store.current?.remove(patientId);
      await refresh();
      if (lockKey.current) {
        const result = await removePatientDetails(patientId);
        setSyncError(result.ok ? undefined : result.error);
      }
    },
    [refresh],
  );

  /** Adds a backup's patients; for the same patient, the newer entry wins. */
  const importPatients = useCallback(
    async (incoming: LocalPatient[]) => {
      const current = (await store.current?.all()) ?? [];
      const result = mergePatients(current, incoming);
      await store.current?.putMany(result.patients);
      await refresh();
      if (result.added + result.updated > 0) await upload(result.patients);
      return { added: result.added, updated: result.updated };
    },
    [refresh, upload],
  );

  /**
   * Turns sync on for my account with a NEW recovery key: stores the key check on the
   * server, keeps the key on this device, and sends all my patients, locked.
   */
  const turnOnSync = useCallback(
    async (recoveryKey: string): Promise<{ ok: true; sent: number } | { ok: false; error: string }> => {
      const bytes = parseRecoveryKey(recoveryKey, keyFormat);
      if (!bytes || !store.current) return { ok: false, error: "Something went wrong. Please try again." };
      const key = await deriveLockKey(bytes);
      const started = await startPatientSync(await makeKeyCheck(key));
      if (!started.ok) return started;
      await store.current.setRecoveryKey(recoveryKey);
      lockKey.current = key;
      setSyncOnHere(true);
      const all = await store.current.all();
      await upload(all);
      return { ok: true, sent: all.length };
    },
    [keyFormat, upload],
  );

  /** patientId -> name, for showing names on the calendar. */
  const names = useMemo(() => new Map(patients.filter((p) => p.name).map((p) => [p.patientId, p.name])), [patients]);
  const byId = useMemo(() => new Map(patients.map((p) => [p.patientId, p])), [patients]);

  return {
    patients,
    names,
    byId,
    ready,
    unavailable,
    syncOnHere,
    syncError,
    save,
    remove,
    importPatients,
    turnOnSync,
  };
}

export type LocalPatients = ReturnType<typeof useLocalPatients>;
