/**
 * Texts: nav (tab bar, sidebar, top row, Account menu, Log Out). English is the source; Hebrew has
 * exactly the same keys (see ../types.ts).
 */
import type { HebrewOf } from "../types";

export const en = {
  /** The tab bar / sidebar ("Patients" is short; the page's title stays "My Patients"). */
  tabs: { home: "Home", calendar: "Calendar", patients: "Patients", courses: "Courses" },
  /** Tab pages by their title, for "Back to …". */
  pages: { home: "Home", calendar: "Calendar", patients: "My Patients", courses: "My Courses" },
  mainNav: "Main",
  backTo: (page: string) => `Back to ${page}`,
  account: "Account",
  accountSettings: "Account Settings",
  userGuide: "User Guide",
  logOut: "Log Out",
  logOutHere: "Log out of this device?",
};

export const he: HebrewOf<typeof en> = {
  tabs: { home: "בית", calendar: "יומן", patients: "מטופלים", courses: "קורסים" },
  pages: { home: "בית", calendar: "יומן", patients: "המטופלים שלי", courses: "הקורסים שלי" },
  mainNav: "ראשי",
  backTo: (page: string) => `חזרה אל ${page}`,
  account: "חשבון",
  accountSettings: "הגדרות חשבון",
  userGuide: "מדריך למשתמש",
  logOut: "התנתקות",
  logOutHere: "להתנתק מהמכשיר הזה?",
};
