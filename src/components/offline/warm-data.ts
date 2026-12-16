/**
 * Offline (O1): fills the device's saved data while online, so the screens work offline even if
 * not opened (calendar weeks weeksBack..weeksAhead, the patients list, …). Uses withOfflineCopy.
 * Owner: offline-screens. Called by offline-engine (ConnectionProvider, with its settings) once per app start while online.
 *
 * STAND-IN: does nothing yet.
 */
import type { OfflineSettings } from "@/lib/offline/types";

export async function warmOfflineData(userId: string, settings: OfflineSettings): Promise<void> {
  void userId;
  void settings;
}
