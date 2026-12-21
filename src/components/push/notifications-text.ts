/**
 * The Notifications row's wording (N1), on its own so the tests can read it without loading the
 * screen. Drafts: n1-lead shows them to the user.
 */
import type { NotificationState } from "@/lib/push/client";

/** The line shown instead of the switch, per state. */
export const NOTIFICATION_NOTES: Partial<Record<NotificationState, string>> = {
  "ios-browser": "On iPhone, notifications work only in the installed app. Install it first (see above).",
  unsupported: "This browser can't show notifications.",
  unavailable: "Notifications aren't available yet.",
  blocked: "Notifications are blocked for this app. Allow them in the device's Settings, then come back.",
};

/** The line under the switch. */
export const NOTIFICATIONS_HINT = "Get a notification for new booking requests and partner changes, even when the app is closed.";
