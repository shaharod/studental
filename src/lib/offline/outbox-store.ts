/**
 * Offline changes (O2): the waiting list on the device (IndexedDB `offline.outboxDbName`, its own
 * database, NOT the O1 copy database). Owner: o2-engine. Contract: docs/o2-contract.md.
 *
 * Two lists, both kept per user (a row carries its userId; another user never reads it):
 *  - "items": changes waiting to be sent, read oldest first;
 *  - "failures": waiting changes the server refused (kept so a reload still shows them).
 * The O1 wipe (login redirect) does NOT touch this database: after the next login by the same user
 * the changes are sent. Only logging out (clearOutbox) deletes a user's rows.
 *
 * Every call opens the database, does its work and closes it again (few, small calls; nothing to
 * hold open across a logout). Without IndexedDB (server render, very old browser) the lists are
 * empty and adding fails (the caller then can't queue: see outbox-run.ts).
 */
import type { OutboxFailure, OutboxItem } from "./types";

const ITEMS = "items";
const FAILURES = "failures";
const BY_USER = "userId";

type ItemRow = { userId: string; id: string; item: OutboxItem };
type FailureRow = { userId: string; id: string; failure: OutboxFailure };

function open(name: string): Promise<IDBDatabase | null> {
  return new Promise((resolve) => {
    if (typeof indexedDB === "undefined") return resolve(null);
    const req = indexedDB.open(name, 1);
    req.onupgradeneeded = () => {
      const d = req.result;
      d.createObjectStore(ITEMS, { keyPath: "id" }).createIndex(BY_USER, "userId");
      d.createObjectStore(FAILURES, { keyPath: "id" }).createIndex(BY_USER, "userId");
    };
    req.onsuccess = () => {
      const d = req.result;
      d.onversionchange = () => d.close(); // let a delete / upgrade elsewhere go ahead
      resolve(d);
    };
    req.onerror = () => resolve(null);
    req.onblocked = () => resolve(null);
  });
}

/** Runs `work` in one transaction; resolves when it is saved (true) or failed (false). */
async function write(name: string, stores: string[], work: (tx: IDBTransaction) => void): Promise<boolean> {
  const d = await open(name);
  if (!d) return false;
  return new Promise((resolve) => {
    try {
      const tx = d.transaction(stores, "readwrite");
      work(tx);
      tx.oncomplete = () => {
        d.close();
        resolve(true);
      };
      tx.onerror = tx.onabort = () => {
        d.close();
        resolve(false);
      };
    } catch {
      d.close();
      resolve(false);
    }
  });
}

async function readAll<T>(name: string, store: string, userId: string): Promise<T[]> {
  const d = await open(name);
  if (!d) return [];
  return new Promise((resolve) => {
    try {
      const req = d.transaction(store, "readonly").objectStore(store).index(BY_USER).getAll(userId);
      req.onsuccess = () => {
        d.close();
        resolve(req.result as T[]);
      };
      req.onerror = () => {
        d.close();
        resolve([]);
      };
    } catch {
      d.close();
      resolve([]);
    }
  });
}

/** Oldest first (createdAt, then id: two changes in the same millisecond keep a fixed order). */
function byAge(a: OutboxItem, b: OutboxItem): number {
  return a.createdAt - b.createdAt || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
}

/** Adds a change to this user's waiting list. False = it couldn't be saved on the device. */
export function addItem(name: string, userId: string, item: OutboxItem): Promise<boolean> {
  return write(name, [ITEMS], (tx) => tx.objectStore(ITEMS).put({ userId, id: item.id, item } satisfies ItemRow));
}

/** This user's waiting changes, oldest first. */
export async function listItems(name: string, userId: string): Promise<OutboxItem[]> {
  const rows = await readAll<ItemRow>(name, ITEMS, userId);
  return rows.map((r) => r.item).sort(byAge);
}

/** Sent: off the list. */
export function removeItem(name: string, itemId: string): Promise<boolean> {
  return write(name, [ITEMS], (tx) => tx.objectStore(ITEMS).delete(itemId));
}

/** The server refused it: off the waiting list, onto the failures (one transaction). */
export function moveToFailures(name: string, userId: string, failure: OutboxFailure): Promise<boolean> {
  return write(name, [ITEMS, FAILURES], (tx) => {
    tx.objectStore(ITEMS).delete(failure.item.id);
    tx.objectStore(FAILURES).put({ userId, id: failure.item.id, failure } satisfies FailureRow);
  });
}

/** This user's refused changes, oldest first. */
export async function listFailures(name: string, userId: string): Promise<OutboxFailure[]> {
  const rows = await readAll<FailureRow>(name, FAILURES, userId);
  return rows.map((r) => r.failure).sort((a, b) => a.at - b.at || byAge(a.item, b.item));
}

/** "OK" on a failure: gone. */
export function removeFailure(name: string, itemId: string): Promise<boolean> {
  return write(name, [FAILURES], (tx) => tx.objectStore(FAILURES).delete(itemId));
}

/** Logout: this user's waiting changes and failures are deleted (other users' rows stay). */
export async function clearUser(name: string, userId: string): Promise<void> {
  const [items, failures] = await Promise.all([readAll<ItemRow>(name, ITEMS, userId), readAll<FailureRow>(name, FAILURES, userId)]);
  if (items.length === 0 && failures.length === 0) return;
  await write(name, [ITEMS, FAILURES], (tx) => {
    for (const r of items) tx.objectStore(ITEMS).delete(r.id);
    for (const r of failures) tx.objectStore(FAILURES).delete(r.id);
  });
}
