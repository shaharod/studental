/**
 * The Notifications row's wording (N1), on its own so the tests can read it without loading the
 * screen. HE stage: the texts live in the catalog (src/lib/i18n/messages/push.ts); these are the
 * English ones, for the English e2e tests.
 */
import { en } from "@/lib/i18n/messages/push";
import type { NotificationState } from "@/lib/push/client";

type PushTexts = typeof en;

/** The line shown instead of the switch, per state. */
export function notificationNote(state: NotificationState, t: PushTexts = en): string | undefined {
  const notes: Partial<Record<NotificationState, string>> = {
    "ios-browser": t.notes.iosBrowser,
    unsupported: t.notes.unsupported,
    unavailable: t.notes.unavailable,
    blocked: t.notes.blocked,
  };
  return notes[state];
}

/** English, for the tests. */
export const NOTIFICATION_NOTES: Partial<Record<NotificationState, string>> = {
  "ios-browser": en.notes.iosBrowser,
  unsupported: en.notes.unsupported,
  unavailable: en.notes.unavailable,
  blocked: en.notes.blocked,
};

/** The line under the switch (English, for the tests). */
export const NOTIFICATIONS_HINT = en.hint;
