/**
 * Texts: inbox (the Inbox screen, its boxes and menu, the Inbox button). The message lines and
 * notice sentences are in `notices` (he-server). English is the source; Hebrew has exactly the same
 * keys (see ../types.ts).
 */
import type { HebrewOf } from "../types";

export const en = {
  title: "Inbox",
  withCount: (n: number) => `Inbox: ${n}`,
  boxes: { schedule: "General", bookings: "Bookings", archive: "Archive" },
  messages: "Messages",
  message: "Message",
  loadFailed: "Couldn't load the inbox.",
  serverDown: "Couldn't reach the server. Please try again.",
  emptyArchive: "Nothing in the Archive",
  empty: "Nothing New",
  archiveKept: (days: number) => `Saved for ${days} days, then gone`,
  groups: { today: "Today", earlier: "Earlier" },
  yesterday: "Yesterday",
  /** A partner's old name, under "… changed their name". */
  was: (name: string) => `Was: ${name}`,
  back: "Back to Inbox",
  gone: "This message is no longer here.",
  noneSelected: "No Message Selected",
  unread: "unread",
  menu: { archive: "Archive", unread: "Mark as Unread", delete: "Delete", more: "More" },
  from: { bookingLink: "Booking Link", app: "Studental" },
  booking: {
    when: "When",
    patient: "Patient",
    address: "Address",
    procedure: "Procedure",
    declineIt: "Decline it?",
    declineHint: "The patient can pick another time from the same link.",
    decline: "Decline",
    time: "Time",
    declineNote: "If you decline, the patient can pick another time from the same link.",
    openPatient: "Open Patient Page",
  },
};

export const he: HebrewOf<typeof en> = {
  title: "תיבת הודעות",
  withCount: (n: number) => `תיבת הודעות: ${n}`,
  boxes: { schedule: "כללי", bookings: "בקשות תור", archive: "ארכיון" },
  messages: "הודעות",
  message: "הודעה",
  loadFailed: "לא ניתן היה לטעון את תיבת ההודעות.",
  serverDown: "אין חיבור לשרת. יש לנסות שוב.",
  emptyArchive: "אין כלום בארכיון",
  empty: "אין הודעות חדשות",
  archiveKept: (days: number) => `נשמר ${days} ימים, ואז נמחק`,
  groups: { today: "היום", earlier: "קודם" },
  yesterday: "אתמול",
  was: (name: string) => `השם הקודם: ${name}`,
  back: "חזרה לתיבת ההודעות",
  gone: "ההודעה הזו כבר לא כאן.",
  noneSelected: "לא נבחרה הודעה",
  unread: "לא נקראה",
  menu: { archive: "העברה לארכיון", unread: "סימון כלא נקראה", delete: "מחיקה", more: "עוד" },
  from: { bookingLink: "קישור לקביעת תור", app: "Studental" },
  booking: {
    when: "מתי",
    patient: "מטופל",
    address: "כתובת",
    procedure: "טיפול",
    declineIt: "לדחות את הבקשה?",
    declineHint: "המטופל יכול לבחור זמן אחר מאותו קישור.",
    decline: "דחייה",
    time: "שעה",
    declineNote: "אם הבקשה תידחה, המטופל יוכל לבחור מועד אחר באותו קישור.",
    openPatient: "פתיחת דף המטופל",
  },
};
