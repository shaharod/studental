/**
 * The patient list on THIS device (browser IndexedDB): patient code -> name + phone.
 *
 * Nothing in this file talks to the server. Names and phones stay here, and in
 * the backup file the user saves. Each account gets its own database, so two
 * people sharing a device don't see each other's names.
 */
import { openDB, type IDBPDatabase } from "idb";
import type { LocalPatient } from "./backup";

const STORE = "patients";
const DB_VERSION = 1;

export type PatientStore = {
  all(): Promise<LocalPatient[]>;
  put(patient: LocalPatient): Promise<void>;
  putMany(patients: LocalPatient[]): Promise<void>;
  remove(patientId: string): Promise<void>;
  close(): void;
};

export async function openPatientStore(dbName: string, userId: string): Promise<PatientStore> {
  const db: IDBPDatabase = await openDB(`${dbName}-${userId}`, DB_VERSION, {
    upgrade(database) {
      database.createObjectStore(STORE, { keyPath: "patientId" });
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
    close: () => db.close(),
  };
}
