/**
 * Offline (O1): delete every saved copy on this device (saved pages + saved data).
 * Called on logout (before leaving), and when the server sends the device to the login page.
 * Owner: offline-engine. STAND-IN: does nothing yet.
 */
export async function wipeOfflineData(): Promise<void> {}
