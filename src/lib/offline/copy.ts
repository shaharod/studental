/**
 * Offline (O1): "ask the server; if that works, save the answer on the device; if the server can't
 * be reached, use the saved answer". Owner: offline-engine. Contract: docs/offline-contract.md.
 *
 * The saved answers live in the browser's on-device database (IndexedDB), one entry per user + key,
 * as plain data (codes, times; patient names are never in it: they stay in the patient store).
 * Logout deletes it all (wipe.ts).
 *
 * The time limit and the database name come from the ConnectionProvider (configureOfflineCopy),
 * which gets them from the server's config. Before that (or outside the app frame) nothing is
 * saved and there is no time limit: the server's answer simply passes through.
 */
import type { ActionResult } from "@/lib/calendar/types";
import { NOT_SAVED_OFFLINE } from "@/lib/form-messages";
import type { CopyResult } from "./types";

/** The event this sends on window after each server call: detail = { ok } (true = the server answered). */
export const SERVER_EVENT = "studental-offline-server";
export type ServerEventDetail = { ok: boolean };

const STORE = "copies";

type CopySettings = { serverTimeoutMs: number; localDbName: string; pageCachePrefix: string };
let settings: CopySettings | null = null;

/** Where the names are remembered on the device, so a logout from a page outside the app frame
 *  (Account Settings → Log out of all devices, opened directly) can still wipe. */
const REMEMBER_KEY = "studental-offline-settings";

/** Called by the ConnectionProvider with the server's config. */
export function configureOfflineCopy(s: CopySettings): void {
  if (settings && settings.localDbName !== s.localDbName) closeDb();
  const changed = !settings || settings.localDbName !== s.localDbName || settings.pageCachePrefix !== s.pageCachePrefix || settings.serverTimeoutMs !== s.serverTimeoutMs;
  settings = { serverTimeoutMs: s.serverTimeoutMs, localDbName: s.localDbName, pageCachePrefix: s.pageCachePrefix };
  if (changed) {
    try {
      localStorage.setItem(REMEMBER_KEY, JSON.stringify(settings));
    } catch {
      // No storage (server render, private mode): the in-memory names still work.
    }
  }
}

/**
 * @param userId whose copy (copies are kept per user; another user never sees them)
 * @param key    what this is, e.g. "calendar:2026-12-13" or "patients:list" (screens choose; stable)
 * @param load   the server call (a server action returning ActionResult)
 */
export async function withOfflineCopy<T>(
  userId: string,
  key: string,
  load: () => Promise<ActionResult<T>>,
): Promise<CopyResult<T>> {
  const s = settings;
  if (!s) {
    const r = await load();
    return r.ok ? { ok: true, data: r.data, savedAt: null } : { ok: false, error: r.error, offline: false };
  }
  const id = `${userId}|${key}`;
  let r: ActionResult<T>;
  try {
    r = await withTimeout(load(), s.serverTimeoutMs);
  } catch {
    // No network, or the server is down / too slow: the saved copy.
    tell(false);
    const saved = await readCopy<T>(s.localDbName, id);
    return saved ? { ok: true, data: saved.data, savedAt: saved.savedAt } : { ok: false, error: NOT_SAVED_OFFLINE, offline: true };
  }
  tell(true);
  if (!r.ok) return { ok: false, error: r.error, offline: false };
  await writeCopy(s.localDbName, id, { data: r.data, savedAt: Date.now() });
  return { ok: true, data: r.data, savedAt: null };
}

function tell(ok: boolean) {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new CustomEvent<ServerEventDetail>(SERVER_EVENT, { detail: { ok } }));
}

/** Rejects when `p` takes longer than `ms` (also used by the O2 outbox). */
export function withTimeout<T>(p: Promise<T>, ms: number): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error("timeout")), ms);
    p.then(
      (v) => {
        clearTimeout(timer);
        resolve(v);
      },
      (e) => {
        clearTimeout(timer);
        reject(e);
      },
    );
  });
}

// --- The on-device database ---------------------------------------------------------------

type Saved<T> = { data: T; savedAt: number };

let db: Promise<IDBDatabase | null> | null = null;

function openDb(name: string): Promise<IDBDatabase | null> {
  if (db) return db;
  db = new Promise((resolve) => {
    if (typeof indexedDB === "undefined") return resolve(null);
    const req = indexedDB.open(name, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE);
    req.onsuccess = () => {
      const d = req.result;
      // Logout (or the service worker) deletes the database: let go of it so that can finish.
      d.onversionchange = () => {
        d.close();
        db = null;
      };
      resolve(d);
    };
    req.onerror = () => resolve(null);
    req.onblocked = () => resolve(null);
  });
  return db;
}

/** Let go of the database (before deleting it). */
export function closeDb(): void {
  const d = db;
  db = null;
  void d?.then((x) => x?.close());
}

async function readCopy<T>(name: string, id: string): Promise<Saved<T> | null> {
  const d = await openDb(name);
  if (!d) return null;
  return new Promise((resolve) => {
    try {
      const req = d.transaction(STORE, "readonly").objectStore(STORE).get(id);
      req.onsuccess = () => resolve((req.result as Saved<T> | undefined) ?? null);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

async function writeCopy<T>(name: string, id: string, value: Saved<T>): Promise<void> {
  const d = await openDb(name);
  if (!d) return;
  await new Promise<void>((resolve) => {
    try {
      const tx = d.transaction(STORE, "readwrite");
      tx.objectStore(STORE).put(value, id);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
      tx.onabort = () => resolve();
    } catch {
      resolve(); // saving is best effort: the fresh answer is still shown
    }
  });
}

/** The configured names (for the wipe: database + saved pages), or null before the provider set them. */
export function offlineCopySettings(): CopySettings | null {
  if (settings) return settings;
  try {
    const saved = JSON.parse(localStorage.getItem(REMEMBER_KEY) ?? "null") as CopySettings | null;
    return saved && typeof saved.localDbName === "string" && typeof saved.pageCachePrefix === "string" ? saved : null;
  } catch {
    return null;
  }
}
