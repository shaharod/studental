"use client";
/**
 * React hook for the patient list stored on THIS device (see lib/patients/local-store.ts).
 *
 * Sync (Revision 4): always on once this device is added (DeviceKeyProvider is "ready"). Every change is
 * also sent to the server LOCKED with my data key (lib/patients/sync-crypto.ts). Names and phones are
 * never sent readable. If sending fails, the change is still saved here. On a device not added yet, names
 * typed here wait on the device (marked unsent) and go up once another device approves it.
 * It also fetches the other devices' changes: when the list opens, when the app comes back
 * to the front, and every few seconds (config calendar.refreshSec). The newest change wins.
 *
 * A phone browser (not the installed app) shows codes only: the names' store isn't even opened (`codesOnly`).
 *
 * While names are off for everyone (config patients.namesOn, `namesOff`) it is the same on every device.
 *
 * Offline (O2): saving a name or phone works offline. The change is marked "unsent" in
 * the store until an upload of that version succeeds (the sync runs again when back online); the
 * sign counts the marks (PatientsWaitingReporter, told by PATIENTS_UNSENT_EVENT).
 */
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { mergePatients, type LocalPatient } from "@/lib/patients/backup";
import type { CalendarSettings } from "@/lib/calendar/types";
import { openPatientStore, PATIENTS_UNSENT_EVENT, PATIENTS_WIPED_EVENT, wipeDue, type PatientStore } from "@/lib/patients/local-store";
import { lockDetails, unlockDetails } from "@/lib/patients/sync-crypto";
import { planSync } from "@/lib/patients/sync-merge";
import { KEY_CHANGED_ERROR } from "@/lib/devices/types";
import { listPatientDetails, removePatientDetails, savePatientDetails } from "@/server/patients/sync-actions";
import { listDeletedPatients } from "@/server/patients/patient-actions";
import { useConnection } from "@/components/offline/connection";
import { useDeviceKey } from "@/components/devices/device-key";

/** The data key, its version and the proof that this device holds it, while this device is added. */
type Lock = { key: CryptoKey; version: number; proof: string };

export function useLocalPatients(settings: CalendarSettings, userId: string) {
  // Plain values only: the page sends a NEW settings object every time the server refreshes it, and
  // an effect depending on it would close and reopen the store in the middle of a sync.
  const { localDbName: dbName, refreshSec, namesOn } = settings;
  const device = useDeviceKey();
  const { status, recheck, phoneBrowser } = device;
  /** A phone browser: no names or phones here, neither shown nor typed (components/devices/names-in-app.tsx). */
  const codesOnly = phoneBrowser === true || !namesOn;
  const dataKey = status.kind === "ready" ? status.dataKey : null;
  const keyVersion = status.kind === "ready" ? status.keyVersion : 0;
  const proof = status.kind === "ready" ? status.proof : "";
  /** Sync is on here: this device is added and holds my data key. */
  const syncOnHere = dataKey !== null;
  /** This device isn't added yet: names from my other devices stay locked (codes show) until it is. */
  const locked = namesOn && status.kind === "needsApproval";
  const store = useRef<PatientStore | null>(null);
  const lock = useRef<Lock | null>(null);
  useEffect(() => {
    lock.current = dataKey ? { key: dataKey, version: keyVersion, proof } : null;
  }, [dataKey, keyVersion, proof]);
  const [patients, setPatients] = useState<LocalPatient[]>([]);
  const [ready, setReady] = useState(false);
  const [unavailable, setUnavailable] = useState(false);
  /** The last sync problem, if sending a change failed (the change is still saved here). */
  const [syncError, setSyncError] = useState<string>();

  // Bumped when this device's names were wiped (it was removed from my devices): the list empties and reopens.
  const [generation, setGeneration] = useState(0);
  useEffect(() => {
    const wiped = () => {
      store.current?.close();
      store.current = null;
      setPatients([]);
      setGeneration((g) => g + 1);
    };
    window.addEventListener(PATIENTS_WIPED_EVENT, wiped);
    return () => window.removeEventListener(PATIENTS_WIPED_EVENT, wiped);
  }, []);

  useEffect(() => {
    if (phoneBrowser !== false || !namesOn) return;
    // A wipe is due (or running): never show these names; the wipe's "done" reopens the empty list.
    if (wipeDue(dbName, userId)) return;
    let cancelled = false;
    // Closed from outside (a wipe started in another tab): forget the names shown here at once.
    const closedOutside = () => {
      if (cancelled) return;
      store.current = null;
      setPatients([]);
    };
    openPatientStore(dbName, userId, closedOutside)
      .then(async (s) => {
        if (cancelled) return s.close();
        store.current = s;
        setPatients(await s.all());
        setReady(true);
      })
      .catch(() => !cancelled && setUnavailable(true)); // e.g. a private browsing window
    return () => {
      cancelled = true;
      store.current?.close();
      store.current = null;
    };
  }, [dbName, userId, generation, phoneBrowser, namesOn]);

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
      if (stale.length > 0) {
        await refresh();
        unsentChanged(); // a change waiting for a deleted patient went with it
      }
    } catch {
      // the store closed while we worked: the next open tries again
    }
  }, [refresh, unsentChanged]);

  // Once the list is open here, forget deleted patients (sync on or not).
  useEffect(() => {
    if (ready) forgetDeleted();
  }, [ready, forgetDeleted]);

  /**
   * Sends these patients to the server, locked with the data key (`l`: by default the current one).
   * If the key changed on another device meanwhile, the server refuses: this device asks for the new key
   * and the next sync sends them again.
   */
  const upload = useCallback(
    async (list: LocalPatient[], l = lock.current): Promise<boolean> => {
      if (!l) return false;
      if (list.length === 0) return true;
      const rows = await Promise.all(
        list.map(async (p) => ({
          patientId: p.patientId,
          locked: await lockDetails(l.key, p.patientId, { name: p.name, phone: p.phone, updatedAt: p.updatedAt }),
        })),
      );
      const result = await savePatientDetails(rows, l.version, l.proof);
      if (!result.ok && result.error === KEY_CHANGED_ERROR) {
        recheck();
        return false;
      }
      setSyncError(result.ok ? undefined : result.error);
      return result.ok;
    },
    [recheck],
  );

  /**
   * Brings this device and the server together: unlocks the server's copies, keeps the
   * newest of each patient here, and sends up what the server lacks or has older.
   */
  // The sync that is running now, if any: a second call waits for it instead of starting another.
  const running = useRef<Promise<boolean> | null>(null);
  const syncNow = useCallback((): Promise<boolean> => {
    const l = lock.current;
    const s = store.current;
    if (!l || !s) return Promise.resolve(false);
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
          const d = await unlockDetails(l.key, row.patientId, row.locked);
          if (d) fromServer.push({ patientId: row.patientId, code: row.code, ...d });
        }
        await forgetDeleted();
        const mine = await s.all();
        const plan = planSync(mine, fromServer);
        if (plan.added + plan.updated > 0) {
          await s.putMany(plan.patients);
          await refresh();
        }
        const ok = await upload(plan.toSend, l);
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
    if (!syncOnHere || !online || !ready) return; // wait for the list to be open, or the first sync does nothing
    syncNow();
    const onVisible = () => document.visibilityState === "visible" && syncNow();
    document.addEventListener("visibilitychange", onVisible);
    const timer = setInterval(() => document.visibilityState === "visible" && syncNow(), refreshSec * 1000);
    return () => {
      document.removeEventListener("visibilitychange", onVisible);
      clearInterval(timer);
    };
  }, [syncOnHere, keyVersion, syncNow, refreshSec, online, ready]);

  // Read inside save (not a dependency), so save keeps its identity when the connection changes.
  const onlineRef = useRef(online);
  useEffect(() => {
    onlineRef.current = online;
  }, [online]);

  /**
   * Saves a name / phone here and sends it (locked). Offline, when the server can't be reached, or
   * while this device isn't added yet, it stays marked unsent and goes with the next sync: `queued` is then true.
   */
  const save = useCallback(
    async (p: Omit<LocalPatient, "updatedAt">): Promise<{ queued: boolean }> => {
      const s = store.current;
      const l = lock.current;
      const saved = { ...p, name: p.name.trim(), phone: p.phone.trim(), updatedAt: Date.now() };
      await s?.put(saved);
      await refresh();
      if (!s) return { queued: false };
      const wait = async () => {
        await s.markUnsent(saved);
        unsentChanged();
        return { queued: true };
      };
      // Online with the key: send it now, and mark it unsent only if that fails (no "waiting" sign flashing by).
      // Even unmarked, a change the server lacks goes with the next sync (newest wins).
      if (!l || !onlineRef.current) return wait();
      try {
        if (await upload([saved], l)) return { queued: false };
        return wait(); // e.g. the key changed on another device: the next sync sends it
      } catch {
        return wait(); // the server couldn't be reached: the next sync sends it
      }
    },
    [refresh, upload, unsentChanged],
  );

  const remove = useCallback(
    async (patientId: string) => {
      await store.current?.remove(patientId);
      await refresh();
      unsentChanged();
      if (lock.current) {
        const result = await removePatientDetails(patientId, lock.current.proof);
        setSyncError(result.ok ? undefined : result.error);
      }
    },
    [refresh, unsentChanged],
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

  /** patientId -> name, for showing names on the calendar. */
  const names = useMemo(() => new Map(patients.filter((p) => p.name).map((p) => [p.patientId, p.name])), [patients]);
  const byId = useMemo(() => new Map(patients.map((p) => [p.patientId, p])), [patients]);

  return {
    patients,
    names,
    byId,
    /** The names are loaded (codes only: there is nothing to wait for). */
    ready: ready || codesOnly,
    unavailable,
    codesOnly,
    /** Codes only on every device (config patients.namesOn): patients are added without a name. */
    namesOff: !namesOn,
    syncOnHere,
    locked,
    syncError,
    save,
    remove,
    importPatients,
    syncNow,
  };
}

export type LocalPatients = ReturnType<typeof useLocalPatients>;
