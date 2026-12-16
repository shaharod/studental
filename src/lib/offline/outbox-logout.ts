/**
 * Offline changes (O2): what logging out needs from the waiting list, also from a page outside the
 * app frame (Account Settings → Log out of all devices has no OutboxProvider).
 * Owner: o2-engine. Contract: docs/o2-contract.md.
 *
 * The provider remembers on the device which database and which user it serves (no names, no
 * changes: just the database name and the user id), so these work without it.
 */
import { clearUser, listItems } from "./outbox-store";
import type { OutboxItem } from "./types";

const REMEMBER_KEY = "studental-outbox";
/** Told on a BroadcastChannel named after the database, so other tabs update their lists. */
export type OutboxBroadcast = { type: "changed"; userId: string } | { type: "sent"; userId: string; items: OutboxItem[] };

type Remembered = { dbName: string; userId: string };

/** Called by the OutboxProvider. */
export function rememberOutbox(dbName: string, userId: string): void {
  try {
    localStorage.setItem(REMEMBER_KEY, JSON.stringify({ dbName, userId } satisfies Remembered));
  } catch {
    // No storage (private mode): logout outside the app frame then can't count or delete; inside it, the provider's values are used.
  }
}

function remembered(): Remembered | null {
  try {
    const r = JSON.parse(localStorage.getItem(REMEMBER_KEY) ?? "null") as Remembered | null;
    return r && typeof r.dbName === "string" && typeof r.userId === "string" ? r : null;
  } catch {
    return null;
  }
}

/** How many changes wait on this device for the user who last used the app here. */
export async function countWaitingOnDevice(): Promise<number> {
  const r = remembered();
  return r ? (await listItems(r.dbName, r.userId)).length : 0;
}

/** Logout: deletes this user's waiting changes and failures (call before the logout action). */
export async function clearOutboxOnLogout(): Promise<void> {
  const r = remembered();
  if (!r) return;
  await clearUser(r.dbName, r.userId);
  try {
    localStorage.removeItem(REMEMBER_KEY);
  } catch {
    // nothing remembered then
  }
  broadcast(r.dbName, { type: "changed", userId: r.userId });
}

/** Tells every OutboxProvider of this browser, this tab's too (no-op where BroadcastChannel is missing). */
export function broadcast(dbName: string, message: OutboxBroadcast): void {
  if (typeof BroadcastChannel === "undefined") return;
  const ch = new BroadcastChannel(dbName);
  ch.postMessage(message);
  ch.close();
}
