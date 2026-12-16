/**
 * Offline (O1): fills the device's saved data while online, so the screens work offline even if
 * not opened (calendar weeks weeksBack..weeksAhead, the patients list, …). Uses withOfflineCopy.
 * Owner: offline-screens. Called by offline-engine once per app start while online (after login).
 *
 * STAND-IN: does nothing yet.
 */
export async function warmOfflineData(userId: string): Promise<void> {
  void userId;
}
