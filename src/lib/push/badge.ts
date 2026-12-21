/**
 * Push notifications (N1): the red number on the app icon (= the Inbox's red count).
 * Set from the page whenever the Inbox count is known or changes, and cleared on logout; the service
 * worker sets it too when a push arrives. Only where the device has it (installed app on iPhone, Mac,
 * Windows; a dot on most Android phones); elsewhere it does nothing. Never throws.
 */
type BadgeNavigator = {
  setAppBadge?: (n?: number) => Promise<void>;
  clearAppBadge?: () => Promise<void>;
};

export async function setAppBadgeCount(count: number): Promise<void> {
  if (typeof navigator === "undefined") return;
  const nav = navigator as BadgeNavigator;
  const n = Number.isFinite(count) ? Math.max(0, Math.floor(count)) : 0;
  try {
    if (n > 0) await nav.setAppBadge?.(n);
    else await nav.clearAppBadge?.();
  } catch {
    // Not allowed here (e.g. no permission, not installed): the icon just shows no number.
  }
}
