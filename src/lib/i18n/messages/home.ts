/** Texts: Home (greeting, Today, the welcome message). English is the source; Hebrew has exactly the same keys (see ../types.ts). */
import type { HebrewOf } from "../types";

export const en = {
  /** By the local hour (config calendar.greetingHours). */
  greeting: { morning: "Good morning", afternoon: "Good afternoon", evening: "Good evening", night: "Good night" },
  today: "Today",
  appointments: (n: number) => (n === 1 ? "1 appointment" : `${n} appointments`),
  noAppointments: "No appointments today.",
  next: (day: string) => `Next: ${day}`,
  openCalendar: "Open the Calendar",
  now: "Now",
  noProcedure: "No procedure",
  /** My role in the appointment. */
  main: "Main",
  assisting: "Assisting",
  /** The partner's role: " · Lexie assisting". */
  partnerAssisting: (name: string) => `${name} assisting`,
  partnerMain: (name: string) => `${name} as main`,
  call: (who: string) => `Call ${who}`,
  welcomeTitle: "Welcome!",
  welcomeText: "This app holds sensitive information (patient names and procedures).",
  passkeyTitle: "Log In with a Passkey Next Time?",
  passkeyText: "Use Face ID, fingerprint or your phone's PIN instead of your password and an emailed code.",
  notNow: "Not Now",
  turnOn: "Turn On",
  passkeyLater: "You can change this any time in Account Settings → Passkeys.",
};

export const he: HebrewOf<typeof en> = {
  greeting: { morning: "בוקר טוב", afternoon: "צהריים טובים", evening: "ערב טוב", night: "לילה טוב" },
  today: "היום",
  appointments: (n: number) => (n === 1 ? "תור אחד" : `${n} תורים`),
  noAppointments: "אין תורים היום.",
  next: (day: string) => `התור הבא: ${day}`,
  openCalendar: "פתיחת היומן",
  now: "עכשיו",
  noProcedure: "ללא טיפול",
  main: { m: "מטפל ראשי", f: "מטפלת ראשית", n: "בתפקיד מטפל ראשי" },
  assisting: { m: "אסיסטנט", f: "אסיסטנטית", n: "בתפקיד אסיסטנט" },
  partnerAssisting: (name: string) => `${name} בתפקיד אסיסטנט`,
  partnerMain: (name: string) => `${name} בתפקיד מטפל ראשי`,
  call: (who: string) => `התקשרות אל ${who}`,
  welcomeTitle: { m: "ברוך הבא!", f: "ברוכה הבאה!", n: "ברוכים הבאים!" },
  welcomeText: "האפליקציה שומרת מידע רגיש (שמות מטופלים וטיפולים).",
  passkeyTitle: "להתחבר עם מפתח גישה בפעם הבאה?",
  passkeyText: "אפשר להשתמש ב-Face ID, בטביעת אצבע או בקוד הטלפון במקום בסיסמה ובקוד שנשלח במייל.",
  notNow: "לא עכשיו",
  turnOn: "הפעלה",
  passkeyLater: "אפשר לשנות את זה בכל זמן בהגדרות חשבון ← מפתחות גישה.",
};
