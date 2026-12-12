"use client";
/**
 * React hook for the patient list stored on THIS device (see lib/patients/local-store.ts).
 *
 * Sync (Revision 3): once sync is on on this device, every change is also sent to the
 * server LOCKED with my recovery key (lib/patients/sync-crypto.ts). Names and phones are
 * never sent readable. If sending fails, the change is still saved here.
 * It also fetches the other devices' changes: when the list opens, when the app comes back
 * to the front, and every few seconds (config calendar.refreshSec). The newest change wins.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { mergePatients, type LocalPatient } from "@/lib/patients/backup";
import type { CalendarSettings } from "@/lib/calendar/types";
import { openPatientStore, type PatientStore } from "@/lib/patients/local-store";
import {
  deriveLockKey,
  formatRecoveryKey,
  isRightKey,
  lockDetails,
  makeKeyCheck,
  parseRecoveryKey,
  unlockDetails,
} from "@/lib/patients/sync-crypto";
import { planSync } from "@/lib/patients/sync-merge";
import {
  getPatientSync,
  listPatientDetails,
  removePatientDetails,
  savePatientDetails,
  startPatientSync,
} from "@/server/patients/sync-actions";

export function useLocalPatients(settings: CalendarSettings, userId: string) {
  const { localDbName: dbName, patientSync: keyFormat, refreshSec } = settings;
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

  /**
   * Brings this device and the server together: unlocks the server's copies, keeps the
   * newest of each patient here, and sends up what the server lacks or has older.
   */
  const busySyncing = useRef(false);
  const syncNow = useCallback(async () => {
    const key = lockKey.current;
    const s = store.current;
    if (!key || !s || busySyncing.current) return;
    busySyncing.current = true;
    try {
      const result = await listPatientDetails();
      if (!result.ok) return setSyncError(result.error);
      const fromServer: LocalPatient[] = [];
      for (const row of result.data) {
        const d = await unlockDetails(key, row.patientId, row.locked);
        if (d) fromServer.push({ patientId: row.patientId, code: row.code, ...d });
      }
      const plan = planSync(await s.all(), fromServer);
      if (plan.added + plan.updated > 0) {
        await s.putMany(plan.patients);
        await refresh();
      }
      await upload(plan.toSend);
    } finally {
      busySyncing.current = false;
    }
  }, [refresh, upload]);

  // Fetch the other devices' changes: now, when the app comes back to the front, and regularly.
  useEffect(() => {
    if (!syncOnHere) return;
    syncNow();
    const onVisible = () => document.visibilityState === "visible" && syncNow();
    document.addEventListener("visibilitychange", onVisible);
    const timer = setInterval(() => document.visibilityState === "visible" && syncNow(), refreshSec * 1000);
    return () => {
      document.removeEventListener("visibilitychange", onVisible);
      clearInterval(timer);
    };
  }, [syncOnHere, syncNow, refreshSec]);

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

  /**
   * Adds THIS device to sync with my existing recovery key (typed or pasted), after checking
   * it's the right key for my account. Then fetches and unlocks all my patients.
   */
  const addThisDevice = useCallback(
    async (typed: string): Promise<{ ok: true; patients: number } | { ok: false; error: string }> => {
      const bytes = parseRecoveryKey(typed, keyFormat);
      if (!bytes) return { ok: false, error: "That isn't a recovery key. Check it and try again." };
      if (!store.current) return { ok: false, error: "Something went wrong. Please try again." };
      const state = await getPatientSync();
      if (!state.ok) return state;
      if (!state.data.on) return { ok: false, error: "Sync isn't on for your account." };
      const key = await deriveLockKey(bytes);
      if (!(await isRightKey(key, state.data.keyCheck))) {
        return { ok: false, error: "That's not the recovery key for your account. Check it and try again." };
      }
      // Keep the key in its usual form (groups with dashes), however it was typed.
      await store.current.setRecoveryKey(formatRecoveryKey(bytes, keyFormat));
      lockKey.current = key;
      await syncNow();
      setSyncOnHere(true);
      return { ok: true, patients: (await store.current.all()).length };
    },
    [keyFormat, syncNow],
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
    addThisDevice,
    syncNow,
  };
}

export type LocalPatients = ReturnType<typeof useLocalPatients>;
