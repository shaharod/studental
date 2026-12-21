/**
 * Offline (O1): delete every saved copy on this device (saved pages + saved data).
 * Called on logout (before leaving), and when the service worker sees the session is over.
 * Owner: offline-engine. The names come from the ConnectionProvider (configureOfflineCopy).
 */
import { closeDb, offlineCopySettings } from "./copy";
import { setAppBadgeCount } from "@/lib/push/badge";

export async function wipeOfflineData(): Promise<void> {
  await setAppBadgeCount(0); // the app icon's red number (N1) goes with the rest
  const s = offlineCopySettings();
  if (!s) return;
  closeDb();
  await Promise.all([deleteDb(s.localDbName), deletePageCopies(s.pageCachePrefix)]);
}

function deleteDb(name: string): Promise<void> {
  return new Promise((resolve) => {
    if (typeof indexedDB === "undefined") return resolve();
    const req = indexedDB.deleteDatabase(name);
    req.onsuccess = req.onerror = req.onblocked = () => resolve();
  });
}

async function deletePageCopies(prefix: string): Promise<void> {
  if (typeof caches === "undefined") return;
  try {
    const keys = await caches.keys();
    await Promise.all(keys.filter((k) => k.startsWith(prefix)).map((k) => caches.delete(k)));
  } catch {
    // Storage not available (e.g. plain http): nothing was saved there.
  }
}
