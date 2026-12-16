"use client";
/**
 * React hook for the patient list stored on THIS device (see lib/patients/local-store.ts).
 *
 * Sync (Revision 3): once sync is on on this device, every change is also sent to the
 * server LOCKED with my recovery key (lib/patients/sync-crypto.ts). Names and phones are
 * never sent readable. If sending fails, the change is still saved here.
 * It also fetches the other devices' changes: when the list opens, when the app comes back
 * to the front, and every few seconds (config calendar.refreshSec). The newest change wins.
 *
 * Offline (O2): saving a name or phone works offline. With sync on, the change is marked "unsent" in
 * the store until an upload of that version succeeds (the sync runs again when back online); the
 * sign counts the marks (PatientsWaitingReporter, told by PATIENTS_UNSENT_EVENT).
 */
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { mergePatients, type LocalPatient } from "@/lib/patients/backup";
import type { CalendarSettings } from "@/lib/calendar/types";
import { openPatientStore, PATIENTS_UNSENT_EVENT, type PatientStore } from "@/lib/patients/local-store";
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
import { listDeletedPatients } from "@/server/patients/patient-actions";
import { useConnection } from "@/components/offline/connection";

export function useLocalPatients(settings: CalendarSettings, userId: string) {
  const { localDbName: dbName, refreshSec } = settings;
  // The page sends a NEW settings object every time the server refreshes it (e.g. after a
  // server action). Build the key format from its plain values so it stays the same object;
  // otherwise the store below would close and reopen in the middle of a sync.
  const { recoveryKeyBytes, recoveryKeyAlphabet, recoveryKeyGroup, confirmChars } = settings.patientSync;
  const keyFormat = useMemo(
    () => ({ recoveryKeyBytes, recoveryKeyAlphabet, recoveryKeyGroup, confirmChars }),
    [recoveryKeyBytes, recoveryKeyAlphabet, recoveryKeyGroup, confirmChars],
  );
  const store = useRef<PatientStore | null>(null);
  const lockKey = useRef<CryptoKey | null>(null);
  const [patients, setPatients] = useState<LocalPatient[]>([]);
  const [ready, setReady] = useState(false);
  const [unavailable, setUnavailable] = useState(false);
  /** Sync is set up on this device (it has my recovery key). */
  const [syncOnHere, setSyncOnHere] = useState(false);
  /** This device's copy of my recovery key (shown on the Account page), or null. */
  const [recoveryKey, setRecoveryKey] = useState<string | null>(null);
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
          setRecoveryKey(keyText);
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

  /** The unsent marks may have changed: the sign reads them again. */
  const unsentChanged = useCallback(() => window.dispatchEvent(new Event(PATIENTS_UNSENT_EVENT)), []);

  const refresh = useCallback(async () => {
    if (store.current) setPatients(await store.current.all());
  }, []);

  /** Forgets the names of patients I deleted (maybe on another device). */
  // Best effort: it never throws. The store is read again after the server answers, because
  // this page may have closed it meanwhile (e.g. the user moved to another page).
  const forgetDeleted = useCallback(async () => {
    try {
      if (!store.current) return;
      const result = await listDeletedPatients();
      const s = store.current;
      if (!result.ok || !s) return;
      const gone = new Set(result.data);
      const stale = (await s.all()).filter((p) => gone.has(p.patientId));
      for (const p of stale) await s.remove(p.patientId);
      if (stale.length > 0) await refresh();
    } catch {
      // the store closed while we worked: the next open tries again
    }
  }, [refresh]);

  // Once the list is open here, forget deleted patients (sync on or not).
  useEffect(() => {
    if (ready) forgetDeleted();
  }, [ready, forgetDeleted]);

  /** Sends these patients to the server, locked with `key` (by default this device's key, if sync is on here). */
  const upload = useCallback(async (list: LocalPatient[], key = lockKey.current): Promise<boolean> => {
    if (!key || list.length === 0) return true;
    const rows = await Promise.all(
      list.map(async (p) => ({
        patientId: p.patientId,
        locked: await lockDetails(key, p.patientId, { name: p.name, phone: p.phone, updatedAt: p.updatedAt }),
      })),
    );
    const result = await savePatientDetails(rows);
    setSyncError(result.ok ? undefined : result.error);
    return result.ok;
  }, []);

  /**
   * Brings this device and the server together: unlocks the server's copies, keeps the
   * newest of each patient here, and sends up what the server lacks or has older.
   */
  // The sync that is running now, if any: a second call waits for it instead of starting another.
  const running = useRef<Promise<boolean> | null>(null);
  const syncNow = useCallback((): Promise<boolean> => {
    const key = lockKey.current;
    const s = store.current;
    if (!key || !s) return Promise.resolve(false);
    if (running.current) return running.current;
    running.current = (async () => {
      try {
        const result = await listPatientDetails();
        if (!result.ok) {
          setSyncError(result.error);
          return false;
        }
        const fromServer: LocalPatient[] = [];
        for (const row of result.data) {
          const d = await unlockDetails(key, row.patientId, row.locked);
          if (d) fromServer.push({ patientId: row.patientId, code: row.code, ...d });
        }
        await forgetDeleted();
        const mine = await s.all();
        const plan = planSync(mine, fromServer);
        if (plan.added + plan.updated > 0) {
          await s.putMany(plan.patients);
          await refresh();
        }
        const ok = await upload(plan.toSend, key);
        // The server now has every version this sync saw (sent now, or already there): not unsent anymore.
        if (ok) {
          await s.clearUnsent(mine);
          unsentChanged();
        }
        return ok;
      } catch {
        // This page closed its store meanwhile (e.g. the user moved to another page). The
        // next page syncs again, so nothing is lost.
        return false;
      } finally {
        running.current = null;
      }
    })();
    return running.current;
  }, [refresh, upload, forgetDeleted, unsentChanged]);

  // Fetch the other devices' changes: now, when the app comes back to the front, and regularly.
  // Offline (O1): the sync just waits (no errors); back online it runs again.
  const { online } = useConnection();
  useEffect(() => {
    if (!syncOnHere || !online) return;
    syncNow();
    const onVisible = () => document.visibilityState === "visible" && syncNow();
    document.addEventListener("visibilitychange", onVisible);
    const timer = setInterval(() => document.visibilityState === "visible" && syncNow(), refreshSec * 1000);
    return () => {
      document.removeEventListener("visibilitychange", onVisible);
      clearInterval(timer);
    };
  }, [syncOnHere, syncNow, refreshSec, online]);

  // Read inside save (not a dependency), so save keeps its identity when the connection changes.
  const onlineRef = useRef(online);
  useEffect(() => {
    onlineRef.current = online;
  }, [online]);

  /**
   * Saves a name / phone here and, with sync on, sends it (locked). Offline, or when the server can't
   * be reached, it stays marked unsent and goes with the next sync: `queued` is then true.
   */
  const save = useCallback(
    async (p: Omit<LocalPatient, "updatedAt">): Promise<{ queued: boolean }> => {
      const s = store.current;
      const key = lockKey.current;
      const saved = { ...p, name: p.name.trim(), phone: p.phone.trim(), updatedAt: Date.now() };
      await s?.put(saved);
      await refresh();
      if (!s || !key) return { queued: false }; // sync off: nothing to send
      await s.markUnsent(saved);
      unsentChanged();
      if (!onlineRef.current) return { queued: true };
      try {
        if (await upload([saved], key)) {
          await s.clearUnsent([saved]);
          unsentChanged();
        }
        return { queued: false };
      } catch {
        return { queued: true }; // the server couldn't be reached: the next sync sends it
      }
    },
    [refresh, upload, unsentChanged],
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
      await forgetDeleted(); // a backup may still hold patients deleted since
      return { added: result.added, updated: result.updated };
    },
    [refresh, upload, forgetDeleted],
  );

  /**
   * Turns sync on for my account with a NEW recovery key: stores the key check on the
   * server, keeps the key on this device, and sends all my patients, locked.
   */
  const turnOnSync = useCallback(
    async (
      recoveryKey: string,
    ): Promise<{ ok: true; sent: number; uploaded: boolean } | { ok: false; error: string }> => {
      // Keep this store and key for the whole job, even if the page changes meanwhile.
      const s = store.current;
      const bytes = parseRecoveryKey(recoveryKey, keyFormat);
      if (!bytes || !s) return { ok: false, error: "Something went wrong. Please try again." };
      const key = await deriveLockKey(bytes);
      const started = await startPatientSync(await makeKeyCheck(key));
      if (!started.ok) return started;
      await s.setRecoveryKey(recoveryKey);
      const all = await s.all();
      const uploaded = await upload(all, key);
      lockKey.current = key;
      setRecoveryKey(recoveryKey);
      setSyncOnHere(true);
      return { ok: true, sent: all.length, uploaded };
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
      const s = store.current;
      if (!s) return { ok: false, error: "Something went wrong. Please try again." };
      const state = await getPatientSync();
      if (!state.ok) return state;
      if (!state.data.on) return { ok: false, error: "Sync isn't on for your account." };
      const key = await deriveLockKey(bytes);
      if (!(await isRightKey(key, state.data.keyCheck))) {
        return { ok: false, error: "That's not the recovery key for your account. Check it and try again." };
      }
      // Keep the key in its usual form (groups with dashes), however it was typed.
      const formatted = formatRecoveryKey(bytes, keyFormat);
      await s.setRecoveryKey(formatted);
      lockKey.current = key;
      setRecoveryKey(formatted);
      await syncNow();
      setSyncOnHere(true);
      return { ok: true, patients: (await s.all()).length };
    },
    [keyFormat, syncNow],
  );

  /**
   * "Remove this device": this device forgets my recovery key and its copy of the names.
   * My other devices and the locked copy on the server stay as they are. It first sends
   * anything the server doesn't have yet, and stops if that fails (so nothing is lost).
   */
  const removeThisDevice = useCallback(async (): Promise<{ ok: true } | { ok: false; error: string }> => {
    const s = store.current;
    if (!s) return { ok: false, error: "Something went wrong. Please try again." };
    if (!(await syncNow())) {
      return { ok: false, error: "Couldn't reach the server to send your latest changes. Check your connection and try again." };
    }
    await s.setRecoveryKey(null);
    await s.clear();
    await s.clearAllUnsent();
    unsentChanged();
    lockKey.current = null;
    setRecoveryKey(null);
    setSyncOnHere(false);
    await refresh();
    return { ok: true };
  }, [syncNow, refresh, unsentChanged]);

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
    recoveryKey,
    syncError,
    save,
    remove,
    importPatients,
    turnOnSync,
    addThisDevice,
    removeThisDevice,
    syncNow,
  };
}

export type LocalPatients = ReturnType<typeof useLocalPatients>;
