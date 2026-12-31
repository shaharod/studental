/**
 * Texts: our own emails (login code, new login, new device, Start Over; src/lib/email) and the anti-scam
 * lines the app shows too (owner he-server). English is the source; Hebrew has exactly the same keys.
 * The Supabase emails (confirm, reset, email change, password changed) are in supabase/templates/*.html.
 *
 * In a sentence with a value, the value comes in already written (the html builder bolds it).
 * PRIVACY: never an IP address, a patient or a key.
 */
import { hePrefix } from "../bidi";
import type { HebrewOf } from "../types";

export const en = {
  /** The email's text direction (the html is wrapped in it). */
  dir: "ltr",
  hi: (firstName: string) => (firstName ? `Hi ${firstName},` : "Hi,"),
  /** Anti-scam (M5 L1): the same words everywhere a password is typed, and in every email. */
  neverAsk: "Studental will never ask for your password. Don't share it with anyone.",
  /** The anti-scam line for the login code (in the email and on the code page). */
  neverAskCode: "Studental will never ask you for this code. Don't share it with anyone.",
  /** Both in one line, on the code page. */
  neverAskCodeOrPassword: "Studental will never ask you for this code or your password.",
  ifYou: "If this was you, you don't need to do anything.",
  changePassword: "Change your password",
  // Login code.
  loginCodeSubject: (code: string) => `${code} is your Studental login code`,
  loginCodeIs: "Your Studental login code is:",
  loginCodeWorks: (min: number, device: string) => `It works for ${min} minutes, for a login from ${device}.`,
  loginNotYou: "If you didn't just try to log in, someone knows your password:",
  changeItNow: "change it now",
  // New login.
  newLoginSubject: "New login to your Studental account",
  newLoginSaid: (device: string, when: string) =>
    `Someone just logged in to your Studental account from a device we haven't seen before: ${device}, on ${when}.`,
  newLoginNotYou: "If it wasn't you, change your password now and log out of all devices:",
  logOutAll: "Log out of all devices (Account Settings)",
  // New device.
  newDeviceSubject: "New device added to your Studental account",
  newDeviceSaid: (device: string, when: string) =>
    `A new device was added to your Studental account: ${device}, on ${when}. It can now see your patients' names.`,
  newDeviceNotYou: "If it wasn't you, remove the device and change your password now:",
  removeDevice: "Remove the device (My Devices)",
  // Start Over.
  startOverSubject: "Your Studental patient names were reset",
  startOverSaid: (device: string, when: string) =>
    `Your Studental account started over on a new device: ${device}, on ${when}. Patient names and phone numbers saved before were deleted, and every other device was removed. Patient codes, appointments, procedures and courses are unchanged.`,
  notYouChange: "If it wasn't you, change your password now:",
  startOverCodeSubject: "Your Studental Start Over code",
  startOverAsked: (device: string) =>
    `Someone asked to start over your Studental account on ${device}. Patient names and phone numbers saved before would be deleted, and your other devices removed.`,
  yourCode: (code: string) => `Your code: ${code}`,
  codeWorks: (min: number) => `It works for ${min} minutes.`,
  startOverWarn: "If this wasn't you, don't share this code with anyone, and change your password now:",
  // Sign-up with an email that already has an account (2026-12-31).
  existingSubject: "You already have a Studental account",
  existingSaid: "Someone just tried to sign up to Studental with this email, but it already has an account. No new account was made.",
  existingLogIn: "To get in, log in with your password. If you forgot it, you can choose a new one:",
  logIn: "Log in",
  chooseNewPassword: "Choose a new password",
  existingNotYou: "If this wasn't you, you can ignore this email. Your account is unchanged.",
  // A device described from its browser (describeDevice): "Safari on iPhone".
  deviceOn: (browser: string, os: string) => `${browser} on ${os}`,
  deviceBrowserOn: (os: string) => `a browser on ${os}`,
  deviceUnknown: "an unknown browser",
};

export const he: HebrewOf<typeof en> = {
  dir: "rtl",
  hi: (firstName: string) => (firstName ? `שלום ${firstName},` : "שלום,"),
  neverAsk: "Studental לעולם לא יבקש את הסיסמה שלך. אין למסור אותה לאף אחד.",
  neverAskCode: "Studental לעולם לא יבקש ממך את הקוד הזה. אין למסור אותו לאף אחד.",
  neverAskCodeOrPassword: "Studental לעולם לא יבקש את הקוד הזה או את הסיסמה שלך.",
  ifYou: "אם הפעולה הזו בוצעה על ידך, אין צורך לעשות דבר.",
  changePassword: "לשינוי הסיסמה",
  loginCodeSubject: (code: string) => `${code} הוא קוד ההתחברות שלך ל-Studental`,
  loginCodeIs: "קוד ההתחברות שלך ל-Studental:",
  loginCodeWorks: (min: number, device: string) => `הקוד תקף ${min} דקות, להתחברות מ-${device}.`,
  loginNotYou: "אם לא ניסית להתחבר עכשיו, מישהו יודע את הסיסמה שלך:",
  changeItNow: "יש לשנות אותה עכשיו",
  newLoginSubject: "התחברות חדשה לחשבון Studental שלך",
  newLoginSaid: (device: string, when: string) =>
    `מישהו התחבר עכשיו לחשבון Studental שלך ממכשיר שלא ראינו קודם: ${device}, בתאריך ${when}.`,
  newLoginNotYou: "אם לא התחברת, יש לשנות את הסיסמה עכשיו ולהתנתק מכל המכשירים:",
  logOutAll: "התנתקות מכל המכשירים (הגדרות חשבון)",
  newDeviceSubject: "נוסף מכשיר חדש לחשבון Studental שלך",
  newDeviceSaid: (device: string, when: string) =>
    `נוסף מכשיר חדש לחשבון Studental שלך: ${device}, בתאריך ${when}. מעכשיו הוא יכול לראות את שמות המטופלים שלך.`,
  newDeviceNotYou: "אם לא הוספת אותו, יש להסיר את המכשיר ולשנות את הסיסמה עכשיו:",
  removeDevice: "הסרת המכשיר (המכשירים שלי)",
  startOverSubject: "שמות המטופלים שלך ב-Studental אופסו",
  startOverSaid: (device: string, when: string) =>
    `בוצעה התחלה מחדש בחשבון Studental שלך, במכשיר חדש: ${device}, בתאריך ${when}. שמות ומספרי טלפון של מטופלים שנשמרו קודם נמחקו, וכל שאר המכשירים הוסרו. קודי מטופלים, תורים, טיפולים וקורסים לא השתנו.`,
  notYouChange: "אם לא ביצעת את הפעולה הזו, יש לשנות את הסיסמה עכשיו:",
  startOverCodeSubject: "קוד ההתחלה מחדש שלך ב-Studental",
  startOverAsked: (device: string) =>
    `התקבלה בקשה להתחיל מחדש את חשבון Studental שלך ${hePrefix("ב", device)}. שמות ומספרי טלפון של מטופלים שנשמרו קודם יימחקו, והמכשירים האחרים יוסרו.`,
  yourCode: (code: string) => `הקוד שלך: ${code}`,
  codeWorks: (min: number) => `הקוד תקף ${min} דקות.`,
  startOverWarn: "אם לא ביקשת את זה, אין למסור את הקוד לאף אחד, ויש לשנות את הסיסמה עכשיו:",
  existingSubject: "כבר יש לך חשבון ב-Studental",
  existingSaid: "התקבל עכשיו ניסיון הרשמה ל-Studental עם האימייל הזה, אבל כבר קיים חשבון עם הכתובת הזו. לא נוצר חשבון חדש.",
  existingLogIn: "כדי להיכנס, יש להתחבר עם הסיסמה. אם הסיסמה נשכחה, אפשר לבחור סיסמה חדשה:",
  logIn: "התחברות",
  chooseNewPassword: "בחירת סיסמה חדשה",
  existingNotYou: "אם הניסיון לא היה שלך, אפשר להתעלם מהאימייל הזה. החשבון לא השתנה.",
  deviceOn: (browser: string, os: string) => `${browser} ${hePrefix("ב", os)}`,
  deviceBrowserOn: (os: string) => `דפדפן ${hePrefix("ב", os)}`,
  deviceUnknown: "דפדפן לא מוכר",
};
