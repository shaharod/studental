/**
 * Texts: booking links on the owner's side (Send Booking Link, Link Ready, the links list, Approve |
 * Decline) and the WhatsApp messages the owner sends a patient. English is the source; Hebrew has
 * exactly the same keys (see ../types.ts).
 * WhatsApp texts are in the OWNER's app language (the patient's language isn't known when she sends
 * them) and in neutral Hebrew (the patient has no profile). Built on her device: the name never reaches the server.
 */
import type { HebrewOf } from "../types";

export const en = {
  /** The messages. `hi` is the greeting from `greeting()` ("Hi Lexie!"). `link` = the patient's page.
   *  Never the code or the procedure: those are only on the page (user, 2027-01-01). */
  whatsapp: {
    greeting: (first: string) => (first ? `Hi ${first}!` : "Hi!"),
    invite: (hi: string, link: string) => `${hi} Pick a time that works for you: ${link}`,
    /** `day` = "Sunday, 10 January". */
    confirm: (hi: string, day: string, time: string, link: string) =>
      `${hi} I scheduled your appointment for ${day} at ${time}. See you there! Details: ${link}`,
    decline: (hi: string, link: string) => `${hi} That time doesn't work for me, could you pick another? ${link}`,
  },
  /** A link's status in the list on the patient's page. */
  /** The dates of a link nobody answered yet: "Any time 6 – 13 Jan". */
  anyTime: (dates: string) => `Any time ${dates}`,
  linkStatus: {
    open: "Waiting for the patient",
    requested: "Waiting for you",
    booked: "Booked",
    expired: "Expired",
    cancelled: "Cancelled",
  },
  /** First word of the dashed block on the calendar: "Waiting · Filling · Lexie". */
  waiting: "Waiting",
  links: "Booking Links",
  cancelLink: "Cancel link",
  cancelLinkTitle: "Cancel Link?",
  cancelLinkBody: "The patient won't be able to use this link any more.",
  cancelLinkFreed: "The time they asked for is freed.",
  keepIt: "Keep it",
  approve: "Approve",
  decline: "Decline",
  /** The waiting change's label offline: "Approve: Filling, Mon 15 Dec 10:00" (never a name). */
  decisionLabel: (approve: boolean, title: string, when: string) => `${approve ? "Approve" : "Decline"}: ${title}, ${when}`,
  // The next two: only the guide's capture script still uses them (goes when the Guide session updates it).
  approvedTell: "Approved. Let the patient know:",
  declinedTell: "Declined. Let the patient know:",
  /** Next to "Approved" / "Declined", above the reply (`name`: the first name, or none). */
  letKnow: (name?: string) => `Let ${name || "the patient"} know:`,
  freeAgain: "The time is free again.",
  whatsApp: "WhatsApp",
  sendWhatsApp: "Send on WhatsApp",
  declining: "Declining…",
  sendTitle: "Send Booking Link",
  from: "From",
  to: "To",
  toBeforeFrom: "“To” is before “From”.",
  maxDays: (n: number) => `At most ${n} days.`,
  timesToOffer: "Times to Offer",
  findingTimes: "Finding times…",
  noTimes: (length: string, partner: string | null) =>
    `No open time of ${length}${partner ? ` shared with ${partner}` : ""} in these dates. Add open slots in the calendar, or choose other dates.`,
  tickOne: "Please tick at least one time.",
  address: "Address (optional)",
  addressPlaceholder: "e.g. Clinic 3, second floor",
  note: "Note for the Patient (optional)",
  notePlaceholder: "e.g. Bring your X-rays",
  patientSees: "The patient sees the address and note. Don't write names, phone numbers or links.",
  createLink: "Create Link",
  linkReady: "Link Ready",
  noPhone: "No phone saved for this patient: WhatsApp will ask which chat.",
  copied: "Copied",
  copyMessage: "Copy Message",
  /** The window with the message for a booked appointment, and what opens it. */
  messageTitle: "Message for the Patient",
  message: "Message",
  preparing: "Preparing the message…",
  pageShows: "The link opens a page with the procedure, time, address and note, and the patient's code in small letters.",
  detailsSaved: "Saved.",
  copyFailed: "Couldn't copy. Select the message and copy it yourself.",
  /** The window list's tick boxes. */
  selected: (n: number, total: number) => `${n} of ${total} selected`,
  selectAll: "Select All",
  clear: "Clear",
};

export const he: HebrewOf<typeof en> = {
  whatsapp: {
    greeting: (first: string) => (first ? `היי ${first}!` : "היי!"),
    invite: (hi: string, link: string) => `${hi} אפשר לבחור כאן מועד שמתאים לך: ${link}`,
    // `day` = "יום ראשון, 10 בינואר".
    confirm: (hi: string, day: string, time: string, link: string) =>
      `${hi} קבעתי לך תור ל${day} בשעה ${time}. נתראה! כל הפרטים כאן: ${link}`,
    decline: (hi: string, link: string) => `${hi} המועד הזה לא מסתדר לי, אפשר לבחור מועד אחר? ${link}`,
  },
  anyTime: (dates: string) => `בכל זמן, ${dates}`,
  linkStatus: {
    open: "ממתין למטופל",
    requested: "ממתין לתשובה שלך",
    booked: "נקבע",
    expired: "פג תוקף",
    cancelled: "בוטל",
  },
  waiting: "ממתין",
  links: "קישורים לקביעת תור",
  cancelLink: "ביטול הקישור",
  cancelLinkTitle: "לבטל את הקישור?",
  cancelLinkBody: "המטופל לא יוכל להשתמש יותר בקישור הזה.",
  cancelLinkFreed: "המועד שהתבקש יתפנה.",
  keepIt: "להשאיר",
  approve: "אישור",
  decline: "דחייה",
  decisionLabel: (approve: boolean, title: string, when: string) => `${approve ? "אישור" : "דחייה"}: ${title}, ${when}`,
  approvedTell: "אושר. יש לעדכן את המטופל:",
  declinedTell: "נדחה. יש לעדכן את המטופל:",
  letKnow: (name?: string) => `יש לעדכן את ${name || "המטופל"}:`,
  freeAgain: "המועד פנוי שוב.",
  whatsApp: "וואטסאפ",
  sendWhatsApp: "שליחה בוואטסאפ",
  declining: "דוחה…",
  sendTitle: "שליחת קישור לקביעת תור",
  from: "מתאריך",
  to: "עד תאריך",
  toBeforeFrom: "תאריך הסיום מוקדם מתאריך ההתחלה.",
  maxDays: (n: number) => `עד ${n} ימים.`,
  timesToOffer: "מועדים להציע",
  findingTimes: "חיפוש מועדים…",
  noTimes: (length: string, partner: string | null) =>
    `אין חלון פנוי של ${length}${partner ? ` משותף עם ${partner}` : ""} בתאריכים האלה. אפשר להוסיף חלונות פנויים ביומן או לבחור תאריכים אחרים.`,
  tickOne: "יש לסמן לפחות מועד אחד.",
  address: "כתובת (לא חובה)",
  addressPlaceholder: "למשל: מרפאה 3, קומה שנייה",
  note: "הערה למטופל (לא חובה)",
  notePlaceholder: "למשל: להביא צילומי רנטגן",
  patientSees: "המטופל רואה את הכתובת ואת ההערה. אין לכתוב שמות, מספרי טלפון או קישורים.",
  createLink: "יצירת קישור",
  linkReady: "הקישור מוכן",
  noPhone: "לא שמור טלפון למטופל הזה: וואטסאפ ישאל לאיזה צ'אט לשלוח.",
  copied: "הועתק",
  copyMessage: "העתקת ההודעה",
  messageTitle: "הודעה למטופל",
  message: "הודעה",
  preparing: "מכין את ההודעה…",
  pageShows: "הקישור פותח דף עם הטיפול, המועד, הכתובת וההערה, ועם קוד המטופל באותיות קטנות.",
  detailsSaved: "נשמר.",
  copyFailed: "ההעתקה לא הצליחה. יש לסמן את ההודעה ולהעתיק אותה ידנית.",
  selected: (n: number, total: number) => `${n} מתוך ${total} נבחרו`,
  selectAll: "בחירת הכול",
  clear: "ניקוי",
};
