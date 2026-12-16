/**
 * Offline (O1): "ask the server; if that works, save the answer on the device; if the server can't
 * be reached, use the saved answer". Owner: offline-engine. Contract: docs/offline-contract.md.
 *
 * STAND-IN: passes the server's answer through and saves nothing. offline-engine replaces it.
 */
import type { ActionResult } from "@/lib/calendar/types";
import type { CopyResult } from "./types";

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
  void userId;
  void key;
  const r = await load();
  return r.ok ? { ok: true, data: r.data, savedAt: null } : { ok: false, error: r.error, offline: false };
}
