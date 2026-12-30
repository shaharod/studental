/**
 * Texts: pwa (installing the app, This Device). English is the source; Hebrew has exactly the same
 * keys (see ../types.ts). Install steps are split around the words shown in bold (the phone's own
 * button names, which the phone shows in its own language).
 */
import type { HebrewOf } from "../types";

export const en = {
  installed: (app: string) => `${app} is installed`,
  whyInstall: (app: string) =>
    `Install ${app} so it opens full screen from its own icon, you can add appointments to your calendar and get notifications, and your device keeps the patient names you type.`,
  keeps: "Keeps your patient list",
  askKeep: "Ask the Device to Keep My Data",
  mayClear: "Your device may clear the patient list when it runs low on space.",
  saveBackup: " Save a backup file now and then.",
  /** Not on any screen since redesign 2 (the bar became a tip on Home); only the user guide's old picture script reads them. */
  banner: "Install for calendar & notifications ›",
  notNow: "Not now",
  installTitle: (app: string) => `Install ${app}`,
  installApp: "Install app",
  ios: {
    s1a: "Tap the ",
    s1b: "Share",
    s1c: " button ",
    s1d: " (Safari: at the bottom of the screen; Chrome: next to the address).",
    s2a: "Scroll down and tap ",
    s2b: "Add to Home Screen",
    s2c: ".",
    s3a: "Tap ",
    s3b: "Add",
    s3c: (app: string) => `. ${app} is now on your home screen.`,
  },
  android: {
    s1a: "Open this page in ",
    s1b: "Chrome",
    s1c: ".",
    s2a: "Tap the menu ",
    s2b: " (top corner).",
    s3a: "Tap ",
    s3b: "Install app",
    s3c: " (or ",
    s3d: "Add to Home screen",
    s3e: ").",
  },
  computer: {
    chrome: "Chrome or Edge: click the install icon at the end of the address bar.",
    safari: "Safari on a Mac: in the menu at the top, File, then Add to Dock.",
  },
  share: "Share",
  declined: "Not installed. You can install it later from Account Settings.",
  fromNow: (app: string) => `From now on, open ${app} from its icon.`,
  moveNames:
    " Patient names you typed in the browser stay in the browser: to move them, save a backup file on the My Patients page here, then load it in the app.",
};

export const he: HebrewOf<typeof en> = {
  installed: (app: string) => `${app} מותקן`,
  whyInstall: (app: string) =>
    `אפשר להתקין את ${app} כדי שייפתח במסך מלא מהסמל שלו, כדי להוסיף תורים ליומן האישי ולקבל התראות, והמכשיר ישמור את שמות המטופלים שמוקלדים בו.`,
  keeps: "שומר את רשימת המטופלים שלך",
  askKeep: "בקשה מהמכשיר לשמור את הנתונים שלי",
  mayClear: "המכשיר עלול למחוק את רשימת המטופלים כשנגמר בו המקום.",
  saveBackup: " כדאי לשמור קובץ גיבוי מדי פעם.",
  banner: "התקנה ליומן ולהתראות ›",
  notNow: "לא עכשיו",
  installTitle: (app: string) => `התקנת ${app}`,
  installApp: "התקנת האפליקציה",
  ios: {
    s1a: "יש להקיש על הכפתור ",
    s1b: "שיתוף",
    s1c: " ",
    s1d: " (בספארי: בתחתית המסך; בכרום: ליד שורת הכתובת).",
    s2a: "לגלול למטה ולהקיש על ",
    s2b: "הוספה למסך הבית",
    s2c: ".",
    s3a: "להקיש על ",
    s3b: "הוספה",
    s3c: (app: string) => `. ${app} נמצא עכשיו במסך הבית.`,
  },
  android: {
    s1a: "יש לפתוח את הדף הזה ב-",
    s1b: "Chrome",
    s1c: ".",
    s2a: "להקיש על התפריט ",
    s2b: " (בפינה העליונה).",
    s3a: "להקיש על ",
    s3b: "התקנת האפליקציה",
    s3c: " (או ",
    s3d: "הוספה למסך הבית",
    s3e: ").",
  },
  computer: {
    chrome: "בכרום או באדג׳: יש ללחוץ על סמל ההתקנה בקצה שורת הכתובת.",
    safari: "בספארי במק: בתפריט העליון, קובץ, ואז הוספה ל-Dock.",
  },
  share: "שיתוף",
  declined: "האפליקציה לא הותקנה. אפשר להתקין אותה מאוחר יותר מהגדרות חשבון.",
  fromNow: (app: string) => `מעכשיו, יש לפתוח את ${app} מהסמל שלו.`,
  moveNames:
    " שמות מטופלים שהוקלדו בדפדפן נשארים בדפדפן: כדי להעביר אותם, יש לשמור קובץ גיבוי בדף המטופלים שלי כאן, ואז לטעון אותו באפליקציה.",
};
