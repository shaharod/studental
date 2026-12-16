/**
 * The patient list on THIS device (browser IndexedDB): patient code -> name + phone.
 * Also this device's copy of my recovery key, once sync is on (Revision 3).
 *
 * Nothing in this file talks to the server. Each account gets its own database,
 * so two people sharing a device don't see each other's names or keys.
 *
 * Offline changes (O2): with sync on, a change saved here but not yet uploaded is marked "unsent"
 * (patient id + the version's updatedAt, in the meta store). The marks are never locked, uploaded
 * or exported: they only say how many changes wait to be sent.
 */
import { openDB, type IDBPDatabase } from "idb";
import type { LocalPatient } from "./backup";

const STORE = "patients";
/** Small values for this device, e.g. the recovery key. Added in version 2. */
const META = "meta";
const RECOVERY_KEY = "recoveryKey";
/** O2: patientId -> updatedAt of the version not uploaded yet. */
const UNSENT = "unsent";
const DB_VERSION = 2;

export type PatientStore = {
  all(): Promise<LocalPatient[]>;
  put(patient: LocalPatient): Promise<void>;
  putMany(patients: LocalPatient[]): Promise<void>;
  remove(patientId: string): Promise<void>;
  /** My recovery key on this device (text, e.g. "K7QM-…"), or null if sync isn't set up here. */
  getRecoveryKey(): Promise<string | null>;
  setRecoveryKey(key: string | null): Promise<void>;
  /** O2: the changes saved here that the server doesn't have yet (patientId -> that version's updatedAt). */
  getUnsent(): Promise<Record<string, number>>;
  /** O2: this version of the patient waits to be uploaded. */
  markUnsent(patient: Pick<LocalPatient, "patientId" | "updatedAt">): Promise<void>;
  /** O2: these versions reached the server: clears their marks (and older ones; never a newer change). */
  clearUnsent(sent: Pick<LocalPatient, "patientId" | "updatedAt">[]): Promise<void>;
  /** O2: forgets every mark (sync turned off on this device). */
  clearAllUnsent(): Promise<void>;
  /** Forgets every name and phone on this device (used by "Remove this device"). */
  clear(): Promise<void>;
  close(): void;
};

export async function openPatientStore(dbName: string, userId: string): Promise<PatientStore> {
  const db: IDBPDatabase = await openDB(`${dbName}-${userId}`, DB_VERSION, {
    upgrade(database, oldVersion) {
      if (oldVersion < 1) database.createObjectStore(STORE, { keyPath: "patientId" });
      if (oldVersion < 2) database.createObjectStore(META);
    },
  });
  return {
    all: () => db.getAll(STORE) as Promise<LocalPatient[]>,
    put: async (patient) => {
      await db.put(STORE, patient);
    },
    putMany: async (patients) => {
      const tx = db.transaction(STORE, "readwrite");
      await Promise.all([...patients.map((p) => tx.store.put(p)), tx.done]);
    },
    remove: (patientId) => db.delete(STORE, patientId),
    getRecoveryKey: async () => ((await db.get(META, RECOVERY_KEY)) as string | undefined) ?? null,
    setRecoveryKey: async (key) => {
      if (key === null) await db.delete(META, RECOVERY_KEY);
      else await db.put(META, key, RECOVERY_KEY);
    },
    getUnsent: async () => ((await db.get(META, UNSENT)) as Record<string, number> | undefined) ?? {},
    markUnsent: async ({ patientId, updatedAt }) => {
      const tx = db.transaction(META, "readwrite");
      const marks = ((await tx.store.get(UNSENT)) as Record<string, number> | undefined) ?? {};
      await tx.store.put({ ...marks, [patientId]: Math.max(updatedAt, marks[patientId] ?? 0) }, UNSENT);
      await tx.done;
    },
    clearUnsent: async (sent) => {
      const tx = db.transaction(META, "readwrite");
      const marks = { ...(((await tx.store.get(UNSENT)) as Record<string, number> | undefined) ?? {}) };
      for (const p of sent) if (marks[p.patientId] !== undefined && marks[p.patientId] <= p.updatedAt) delete marks[p.patientId];
      await tx.store.put(marks, UNSENT);
      await tx.done;
    },
    clearAllUnsent: () => db.delete(META, UNSENT),
    clear: () => db.clear(STORE),
    close: () => db.close(),
  };
}

/** O2: how many patient changes on this device wait to be uploaded (0 when the store can't be opened). */
export async function countUnsent(dbName: string, userId: string): Promise<number> {
  try {
    const s = await openPatientStore(dbName, userId);
    try {
      return Object.keys(await s.getUnsent()).length;
    } finally {
      s.close();
    }
  } catch {
    return 0;
  }
}

/** O2: told on window when the unsent marks may have changed (the sign's count reads them again). */
export const PATIENTS_UNSENT_EVENT = "studental-patients-unsent";
