/**
 * Texts: the patient's booking page (/b/<code>). English is the source; Hebrew has exactly the same keys
 * (see ../types.ts). The patient has no profile, so the Hebrew is neutral only (no male/female forms).
 * `first` is the owner's first name. Never a procedure, patient name, phone or code.
 */
import type { HebrewOf } from "../types";

/** "About 45 minutes", "About 1 hour", "About 2½ hours", "About 2 hours 15 minutes". */
function aboutLengthEn(minutes: number): string {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  const hours = (n: number | string, plural: boolean) => `${n} ${plural ? "hours" : "hour"}`;
  if (h === 0) return `About ${m} minutes`;
  if (m === 0) return `About ${hours(h, h > 1)}`;
  if (m === 30) return `About ${hours(`${h}½`, true)}`;
  return `About ${hours(h, h > 1)} ${m} minutes`;
}

/** "כ-45 דקות", "כשעה", "כשעתיים", "כ-3 שעות", "כשעה וחצי", "כשעתיים ו-15 דקות". */
function aboutLengthHe(minutes: number): string {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  const hours = h === 1 ? "כשעה" : h === 2 ? "כשעתיים" : `כ-${h} שעות`;
  if (h === 0) return `כ-${m} דקות`;
  if (m === 0) return hours;
  if (m === 30) return `${hours} וחצי`;
  return `${hours} ו-${m} דקות`;
}

export const en = {
  title: (ownerName: string) => `Your Appointment with ${ownerName}`,
  titleNoName: "Your Appointment",
  calendarTitle: (ownerName: string) => `Appointment with ${ownerName}`,
  length: "Length",
  address: "Address",
  note: "Note",
  aboutLength: aboutLengthEn,
  chooseDay: "Choose a day",
  chooseTime: "Choose a time",
  confirmLabel: "Confirm",
  confirm: (when: string) => `${when}. Request this time?`,
  request: "Request",
  back: "Back",
  noTimes: (first: string) => `No times are free on this link right now. Please contact ${first}.`,
  waitingLabel: "Waiting",
  waiting: (first: string) => `Request sent. ${first} will confirm on WhatsApp.`,
  confirmedLabel: "Confirmed",
  confirmed: "Your appointment is confirmed.",
  addToCalendar: "Add to My Calendar",
  contact: (first: string) => `To cancel or change, contact ${first}.`,
  inactive: (first: string | null) =>
    first ? `This link is no longer active. Please contact ${first}.` : "This link is no longer active. Please contact the person who sent it.",
  /** What the patient sees when a Request doesn't go through (by the server's reason). */
  failed: {
    taken: "Sorry, someone just took that time. Please choose another.",
    inactive: "This link is no longer active.",
    too_many_tries: "Too many tries. Please wait a few minutes and try again.",
    not_human: "We couldn't confirm the request. Please try again.",
    error: "Something went wrong. Please try again.",
  },
  /** The page failed to load (error.tsx). */
  loadFailed: "Something went wrong. Please try again in a moment.",
  privacy:
    "Studental runs this page for the dental student who sent you the link, so you can pick a time for your visit. We keep only the time you pick.",
  privacyPolicy: "Privacy Policy",
};

export const he: HebrewOf<typeof en> = {
  title: (ownerName: string) => `התור שלך אצל ${ownerName}`,
  titleNoName: "התור שלך",
  calendarTitle: (ownerName: string) => `תור אצל ${ownerName}`,
  length: "משך",
  address: "כתובת",
  note: "הערה",
  aboutLength: aboutLengthHe,
  chooseDay: "בחירת יום",
  chooseTime: "בחירת שעה",
  confirmLabel: "אישור",
  confirm: (when: string) => `${when}. לבקש את המועד הזה?`,
  request: "שליחת בקשה",
  back: "חזרה",
  noTimes: (first: string) => `אין כרגע מועדים פנויים בקישור הזה. אפשר לפנות אל ${first}.`,
  waitingLabel: "ממתין לאישור",
  waiting: (first: string) => `הבקשה נשלחה. האישור יגיע מ${first} בוואטסאפ.`,
  confirmedLabel: "מאושר",
  confirmed: "התור שלך אושר.",
  addToCalendar: "הוספה ליומן שלי",
  contact: (first: string) => `לביטול או לשינוי, יש לפנות אל ${first}.`,
  inactive: (first: string | null) =>
    first ? `הקישור הזה כבר לא פעיל. יש לפנות אל ${first}.` : "הקישור הזה כבר לא פעיל. יש לפנות למי ששלח אותו.",
  failed: {
    taken: "מצטערים, המועד הזה נתפס הרגע. יש לבחור מועד אחר.",
    inactive: "הקישור הזה כבר לא פעיל.",
    too_many_tries: "יותר מדי ניסיונות. יש להמתין כמה דקות ולנסות שוב.",
    not_human: "לא הצלחנו לאשר את הבקשה. יש לנסות שוב.",
    error: "משהו השתבש. יש לנסות שוב.",
  },
  loadFailed: "משהו השתבש. יש לנסות שוב בעוד רגע.",
  privacy:
    "Studental מפעילה את הדף הזה עבור מי ששלח לך את הקישור (סטודנט או סטודנטית לרפואת שיניים), כדי שאפשר יהיה לבחור מועד לביקור. נשמר רק המועד שנבחר.",
  privacyPolicy: "מדיניות פרטיות",
};
