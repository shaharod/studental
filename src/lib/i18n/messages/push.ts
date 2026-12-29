/**
 * Texts: push (the Notifications row on This Device). The notification messages themselves are in
 * `notices` (he-server). English is the source; Hebrew has exactly the same keys (see ../types.ts).
 */
import type { HebrewOf } from "../types";

export const en = {
  row: "Notifications",
  hint: "Get a notification for new booking requests and partner changes, even when the app is closed.",
  /** The line shown instead of the switch, per state. */
  notes: {
    iosBrowser: "On iPhone, notifications work only in the installed app. Install it first (see above).",
    unsupported: "This browser can't show notifications.",
    unavailable: "Notifications aren't available yet.",
    blocked: "Notifications are blocked for this app. Allow them in the device's Settings, then come back.",
  },
  turnOnFailed: "Couldn't turn on notifications. Please try again.",
};

export const he: HebrewOf<typeof en> = {
  row: "התראות",
  hint: "התראה על בקשות תור חדשות ועל שינויים של שותפים, גם כשהאפליקציה סגורה.",
  notes: {
    iosBrowser: "באייפון, התראות עובדות רק באפליקציה המותקנת. יש להתקין אותה קודם (ראו למעלה).",
    unsupported: "הדפדפן הזה לא יכול להציג התראות.",
    unavailable: "התראות עדיין לא זמינות.",
    blocked: "ההתראות חסומות לאפליקציה הזו. יש לאפשר אותן בהגדרות המכשיר ולחזור לכאן.",
  },
  turnOnFailed: "לא ניתן היה להפעיל התראות. יש לנסות שוב.",
};
