/**
 * The patient list on THIS device (browser IndexedDB): patient code -> name + phone.
 *
 * Nothing in this file talks to the server. Each account gets its own database,
 * so two people sharing a device don't see each other's names.
 *
 * Offline changes (O2): a change saved here but not yet uploaded is marked "unsent"
 * (patient id + the version's updatedAt, in the meta store). The marks are never locked, uploaded
 * or exported: they only say how many changes wait to be sent.
 */
import { openDB, type IDBPDatabase } from "idb";
import type { LocalPatient } from "./backup";

const STORE = "patients";
/** Small values for this device (the unsent marks). Added in version 2. */
const META = "meta";
/** O2: patientId -> updatedAt of the version not uploaded yet. */
const UNSENT = "unsent";
const DB_VERSION = 2;

export type PatientStore = {
  all(): Promise<LocalPatient[]>;
  put(patient: LocalPatient): Promise<void>;
  putMany(patients: LocalPatient[]): Promise<void>;
  remove(patientId: string): Promise<void>;
  /** O2: the changes saved here that the server doesn't have yet (patientId -> that version's updatedAt).
   *  A mark whose patient is no longer on this device counts for nothing: there is nothing left to send. */
  getUnsent(): Promise<Record<string, number>>;
  /** O2: this version of the patient waits to be uploaded. */
  markUnsent(patient: Pick<LocalPatient, "patientId" | "updatedAt">): Promise<void>;
  /** O2: these versions reached the server: clears their marks (and older ones; never a newer change),
   *  and marks whose patient is gone from this device. */
  clearUnsent(sent: Pick<LocalPatient, "patientId" | "updatedAt">[]): Promise<void>;
  /** O2: forgets every mark. */
  clearAllUnsent(): Promise<void>;
  /** Forgets every name and phone on this device. */
  clear(): Promise<void>;
  close(): void;
};

/**
 * Opens this account's list. `onClosed`: told when the list was closed from outside (it's being wiped, e.g. this
 * device was removed): the connection lets go at once, so the wipe isn't blocked.
 */
export async function openPatientStore(dbName: string, userId: string, onClosed?: () => void): Promise<PatientStore> {
  const db: IDBPDatabase = await openDB(`${dbName}-${userId}`, DB_VERSION, {
    upgrade(database, oldVersion) {
      if (oldVersion < 1) database.createObjectStore(STORE, { keyPath: "patientId" });
      if (oldVersion < 2) database.createObjectStore(META);
    },
    blocking() {
      db.close();
      onClosed?.();
    },
    terminated() {
      onClosed?.();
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
    remove: async (patientId) => {
      // Its unsent mark goes too: a deleted patient's change is never sent, so the mark would stay forever.
      const tx = db.transaction([STORE, META], "readwrite");
      await tx.objectStore(STORE).delete(patientId);
      const marks = { ...(((await tx.objectStore(META).get(UNSENT)) as Record<string, number> | undefined) ?? {}) };
      if (marks[patientId] !== undefined) {
        delete marks[patientId];
        await tx.objectStore(META).put(marks, UNSENT);
      }
      await tx.done;
    },
    getUnsent: async () => {
      const tx = db.transaction([STORE, META]);
      const marks = ((await tx.objectStore(META).get(UNSENT)) as Record<string, number> | undefined) ?? {};
      const here = new Set(await tx.objectStore(STORE).getAllKeys());
      await tx.done;
      return Object.fromEntries(Object.entries(marks).filter(([id]) => here.has(id)));
    },
    markUnsent: async ({ patientId, updatedAt }) => {
      const tx = db.transaction(META, "readwrite");
      const marks = ((await tx.store.get(UNSENT)) as Record<string, number> | undefined) ?? {};
      await tx.store.put({ ...marks, [patientId]: Math.max(updatedAt, marks[patientId] ?? 0) }, UNSENT);
      await tx.done;
    },
    clearUnsent: async (sent) => {
      const tx = db.transaction([STORE, META], "readwrite");
      const marks = { ...(((await tx.objectStore(META).get(UNSENT)) as Record<string, number> | undefined) ?? {}) };
      const now = new Map(((await tx.objectStore(STORE).getAll()) as LocalPatient[]).map((p) => [p.patientId, p.updatedAt]));
      const reached = new Map(sent.map((p) => [p.patientId, p.updatedAt]));
      for (const [id, marked] of Object.entries(marks)) {
        const at = reached.get(id);
        // Sent: that version or a newer one, or exactly what is on this device now (the device's clock was set
        // back since the mark was made, so the mark looks newer than the change it stands for).
        if (!now.has(id) || (at !== undefined && (marked <= at || at === now.get(id)))) delete marks[id];
      }
      await tx.objectStore(META).put(marks, UNSENT);
      await tx.done;
    },
    clearAllUnsent: () => db.delete(META, UNSENT),
    clear: () => db.clear(STORE),
    close: () => db.close(),
  };
}

/** O2: how many patient changes on this device wait to be uploaded (0 when the store can't be opened). */
export async function countUnsent(dbName: string, userId: string): Promise<number> {
  if (wipeDue(dbName, userId)) return 0;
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

// ---------------------------------------------------------------------------
// Wiping the names on this device (Revision 4: this device was removed from my devices).
// A flag in localStorage says a wipe is due, set BEFORE the wipe starts and cleared only once it's done:
// if the app closes or the wipe is blocked, the next start finishes it, and the list never opens meanwhile.
// ---------------------------------------------------------------------------

const wipeFlag = (dbName: string, userId: string) => `${dbName}-${userId}-wipe`;

/** Told on window after this account's names on this device were wiped (open lists empty themselves). */
export const PATIENTS_WIPED_EVENT = "studental-patients-wiped";

/** Is a wipe of this account's names due on this device? (The list must not show them.) */
export function wipeDue(dbName: string, userId: string): boolean {
  try {
    return localStorage.getItem(wipeFlag(dbName, userId)) !== null;
  } catch {
    return false;
  }
}

/**
 * Deletes this account's names on this device and waits until the browser has really done it (a delete that is
 * "blocked" by another open copy isn't done). true when done; false if it couldn't finish within `waitMs`
 * (the flag stays, so the next start tries again).
 */
export async function wipePatientStore(dbName: string, userId: string, waitMs: number): Promise<boolean> {
  try {
    localStorage.setItem(wipeFlag(dbName, userId), "1");
  } catch {
    // no localStorage (very rare): still wipe now
  }
  window.dispatchEvent(new Event(PATIENTS_WIPED_EVENT)); // open lists here close and empty themselves first
  const done = await new Promise<boolean>((resolve) => {
    if (typeof indexedDB === "undefined") return resolve(true);
    const timer = setTimeout(() => resolve(false), waitMs);
    const req = indexedDB.deleteDatabase(`${dbName}-${userId}`);
    req.onsuccess = () => {
      clearTimeout(timer);
      resolve(true);
    };
    req.onerror = () => {
      clearTimeout(timer);
      resolve(false);
    };
    // onblocked: keep waiting; the others are told (blocking) and let go, then onsuccess comes.
  });
  if (done) {
    try {
      localStorage.removeItem(wipeFlag(dbName, userId));
    } catch {
      // nothing to clear
    }
    window.dispatchEvent(new Event(PATIENTS_WIPED_EVENT));
  }
  return done;
}

/**
 * Names are off (config patients.namesOn): deletes the names of EVERY account that ever logged in on this device,
 * also ones logged out now. Best effort: a browser that can't list its databases skips it (then only the
 * logged-in account's own wipe runs), and one held open by another copy goes when that lets go.
 */
export async function wipeAllPatientStores(dbName: string): Promise<void> {
  if (typeof indexedDB === "undefined" || !indexedDB.databases) return;
  const found = await indexedDB.databases().catch(() => []);
  for (const { name } of found) if (name?.startsWith(`${dbName}-`)) indexedDB.deleteDatabase(name);
}

/** O2: told on window when the unsent marks may have changed (the sign's count reads them again). */
export const PATIENTS_UNSENT_EVENT = "studental-patients-unsent";
