/**
 * The patient list on THIS device (browser IndexedDB): patient code -> name + phone.
 * Also this device's copy of my recovery key, once sync is on (Revision 3).
 *
 * Nothing in this file talks to the server. Each account gets its own database,
 * so two people sharing a device don't see each other's names or keys.
 */
import { openDB, type IDBPDatabase } from "idb";
import type { LocalPatient } from "./backup";

const STORE = "patients";
/** Small values for this device, e.g. the recovery key. Added in version 2. */
const META = "meta";
const RECOVERY_KEY = "recoveryKey";
const DB_VERSION = 2;

export type PatientStore = {
  all(): Promise<LocalPatient[]>;
  put(patient: LocalPatient): Promise<void>;
  putMany(patients: LocalPatient[]): Promise<void>;
  remove(patientId: string): Promise<void>;
  /** My recovery key on this device (text, e.g. "K7QM-…"), or null if sync isn't set up here. */
  getRecoveryKey(): Promise<string | null>;
  setRecoveryKey(key: string | null): Promise<void>;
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
    clear: () => db.clear(STORE),
    close: () => db.close(),
  };
}
