/**
 * Texts: notices (partner notices, inbox summaries, push messages; owner he-server). English is the
 * source; Hebrew has exactly the same keys (see ../types.ts).
 *
 * Used by src/lib/schedule/notice-text.ts, src/lib/inbox/summary.ts and src/lib/push/text.ts.
 * Hebrew never conjugates a verb for the PARTNER (we don't know their gender): "Meredith: נפתחו …".
 *
 * PRIVACY: these texts get only a partner's name, times and a device name (never a patient).
 */
import { hePrefix } from "../bidi";
import type { HebrewOf } from "../types";

/** Hebrew weekday names, Sunday first (0 = Sunday, like the notice code). */
const HE_DAYS = ["ראשון", "שני", "שלישי", "רביעי", "חמישי", "שישי", "שבת"];

export const en = {
  /** The joining word before the last item of a list: "a, b and c". */
  and: (last: string) => `and ${last}`,
  andMore: "and more",
  /** "Sundays" (`name` = the weekday's full name in this language, `weekday` 0 = Sunday). */
  weekdayPlural: (_weekday: number, name: string) => `${name}s`,
  // The notice's sentence (`what` = the spans, already written: "Sundays, 10:00–13:00, 1 Mar – 30 Jun").
  opened: (who: string, what: string) => `${who} opened ${what}.`,
  removed: (who: string, what: string) => `${who} removed ${what}.`,
  openedAndRemoved: (who: string, opened: string, removed: string) => `${who} opened ${opened}, and removed ${removed}.`,
  changedDay: (who: string, day: string, opened: string, removed: string) =>
    `${who} changed ${day}: opened ${opened}, removed ${removed}.`,
  changedShared: (who: string) => `${who} changed shared slots.`,
  approved: (who: string, what: string) => `${who} approved your open slots: ${what}.`,
  nameChanged: (oldName: string, newName: string) => `${oldName} changed their name to ${newName}.`,
  nameChangedShort: (who: string) => `${who} changed their name.`,
  deviceAdded: (name: string) =>
    `New device added: ${name}. If it wasn't you, remove it under Account Settings → My Devices and change your password.`,
  deviceAddedUnnamed:
    "A new device was added. If it wasn't you, remove it under Account Settings → My Devices and change your password.",
  /** `device`: where it happened, or "" when unknown. */
  startOver: (device: string) =>
    `Your account started over${device ? ` on ${device}` : ""}: patient names saved before were deleted and your other devices were removed. If it wasn't you, change your password now.`,
  // When a notice arrived.
  today: (time: string) => `Today, ${time}`,
  yesterday: (time: string) => `Yesterday, ${time}`,
  /** The opened notice's rows: a day that doesn't repeat; and the titles when it has both kinds. */
  once: "Once",
  openedTitle: "Opened",
  removedTitle: "Removed",
  // Buttons and what was answered.
  openSame: "Open the Same",
  removeMine: "Remove Mine Too",
  stopShowing: (who: string) => `Stop Showing It to ${who}`,
  outcome: { opened_same: "Opened the Same", removed_mine: "Removed Mine", stopped_showing: "Stopped Showing" },
  // One line (Inbox list) = the push title.
  lineBookingRequest: "New booking request",
  lineOpened: (who: string) => `${who} opened shared slots`,
  lineRemoved: (who: string) => `${who} removed shared slots`,
  lineChanged: (who: string) => `${who} changed shared slots`,
  lineApproved: (who: string) => `${who} approved your open slots`,
  lineNameChange: (oldName: string) => `${oldName} changed their name`,
  lineDeviceAdded: "New device added",
  lineStartOver: "Your account started over",
  bookingStatus: { waiting: "Waiting", approved: "Approved", declined: "Declined", expired: "Expired" },
  /** Push body when slots were opened and removed. */
  pushChangedBody: (opened: string, removed: string) => `Opened ${opened}. Removed ${removed}`,
};

export const he: HebrewOf<typeof en> = {
  // Before a digit or Latin letters Hebrew writes ו- (ו-10:00); before a word, joined (וחמישי).
  // (A time range starts with an invisible left-to-right mark, see format.ts.)
  and: (last: string) => (/^\u2066?[\d\p{Script=Latin}]/u.test(last) ? `ו-${last}` : `ו${last}`),
  andMore: "ועוד",
  weekdayPlural: (weekday: number) => `ימי ${HE_DAYS[weekday] ?? ""}`,
  opened: (who: string, what: string) => `${who}: נפתחו חלונות משותפים, ${what}.`,
  removed: (who: string, what: string) => `${who}: הוסרו חלונות משותפים, ${what}.`,
  openedAndRemoved: (who: string, opened: string, removed: string) => `${who}: נפתחו ${opened}, והוסרו ${removed}.`,
  changedDay: (who: string, day: string, opened: string, removed: string) =>
    `${who}: שינוי ב${day}: נפתחו ${opened}, הוסרו ${removed}.`,
  changedShared: (who: string) => `${who}: החלונות המשותפים השתנו.`,
  approved: (who: string, what: string) => `${who}: החלונות הפנויים שלך אושרו, ${what}.`,
  nameChanged: (oldName: string, newName: string) => `${oldName}: השם שונה ${hePrefix("ל", newName)}.`,
  nameChangedShort: (who: string) => `${who}: השם שונה.`,
  deviceAdded: (name: string) =>
    `נוסף מכשיר חדש: ${name}. אם לא ביצעת את הפעולה הזו, יש להסיר אותו בהגדרות חשבון ← המכשירים שלי ולשנות את הסיסמה.`,
  deviceAddedUnnamed:
    "נוסף מכשיר חדש. אם לא ביצעת את הפעולה הזו, יש להסיר אותו בהגדרות חשבון ← המכשירים שלי ולשנות את הסיסמה.",
  startOver: (device: string) =>
    `בוצעה התחלה מחדש בחשבון שלך${device ? ` (${hePrefix("ב", device)})` : ""}: שמות המטופלים שנשמרו קודם נמחקו והמכשירים האחרים הוסרו. אם לא ביצעת את הפעולה הזו, יש לשנות את הסיסמה עכשיו.`,
  today: (time: string) => `היום, ${time}`,
  yesterday: (time: string) => `אתמול, ${time}`,
  once: "פעם אחת",
  openedTitle: "נפתחו",
  removedTitle: "הוסרו",
  openSame: "לפתוח גם אצלי",
  removeMine: "להסיר גם אצלי",
  stopShowing: (who: string) => `להפסיק להציג ${hePrefix("ל", who)}`,
  outcome: { opened_same: "נפתח גם אצלי", removed_mine: "הוסר גם אצלי", stopped_showing: "הוסתר" },
  lineBookingRequest: "בקשת תור חדשה",
  lineOpened: (who: string) => `${who}: נפתחו חלונות משותפים`,
  lineRemoved: (who: string) => `${who}: הוסרו חלונות משותפים`,
  lineChanged: (who: string) => `${who}: החלונות המשותפים השתנו`,
  lineApproved: (who: string) => `${who}: החלונות הפנויים שלך אושרו`,
  lineNameChange: (oldName: string) => `${oldName}: השם שונה`,
  lineDeviceAdded: "נוסף מכשיר חדש",
  lineStartOver: "בוצעה התחלה מחדש",
  bookingStatus: { waiting: "ממתינה", approved: "אושרה", declined: "נדחתה", expired: "פג תוקף" },
  pushChangedBody: (opened: string, removed: string) => `נפתחו ${opened}. הוסרו ${removed}`,
};
