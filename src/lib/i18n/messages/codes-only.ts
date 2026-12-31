/**
 * Texts that change while patient names are off (config patients.namesOn = false, user 2026-12-31):
 * laid over the normal texts by getMessages(), so the normal ones come back with the switch.
 * Only texts that speak of patient names or phones, or of WhatsApp, belong here.
 */
import type { HebrewOf } from "../types";
import type { Messages } from "./index";

/** Some of the texts: any key may be left out (then the normal text stays). */
type Some<T> = { [K in keyof T]?: T[K] extends string | ((...args: never[]) => string) ? T[K] : Some<T[K]> };
type SomeHebrew = Some<{ [A in keyof Messages]: HebrewOf<Messages[A]> }>;

const NO_DETAILS = "Don't write patient names, phone numbers or ID numbers.";
const NO_DETAILS_HE = "אין לכתוב שמות, מספרי טלפון או מספרי זהות של מטופלים.";

export const en: Some<Messages> = {
  patients: {
    list: { exportHint: "Save a file with codes and visits" },
    exportFile: { warning: "This file has your patients' codes and procedures. Keep it private, and don't send it to anyone." },
    delete: { deletes: (who: string) => `This deletes ${who} and their past appointments. It can't be undone.` },
  },
  calendar: {
    partnerSees: `Your partner and the patient see this: no private remarks. ${NO_DETAILS}`,
    partnerSeesOnly: `Your partner and the patient see this: no private remarks. ${NO_DETAILS}`,
    partnerIsMain: (name: string) => `${name} is the main. The patient belongs to them.`,
    partnerOwns: (name: string) => `The patient belongs to ${name}. Only ${name} can change this appointment.`,
    newPatientSub: () => "Gets a code when you book",
  },
  booking: { patientSees: `The patient sees the address and note. ${NO_DETAILS} No links.` },
  bookingPublic: { waiting: (first: string) => `Request sent. ${first} will let you know.` },
  home: { welcomeText: "This app holds sensitive information (patient codes and procedures)." },
  pwa: { whyInstall: (app: string) => `Install ${app} so it opens full screen from its own icon, and you can add appointments to your calendar and get notifications.` },
  errors: { syncFailed: "Couldn't reach the server. Please try again." },
  settings: {
    deleteAccount: {
      item4: "this device's own key",
      formerPartner: "Past appointments your partners own keep you as \"a former partner\".",
    },
  },
  notices: {
    startOver: (device: string) =>
      `Your account started over${device ? ` on ${device}` : ""}: your other devices were removed. If it wasn't you, change your password now.`,
  },
  email: {
    newDeviceSaid: (device: string, when: string) => `A new device was added to your Studental account: ${device}, on ${when}.`,
    startOverSubject: "Your Studental account started over",
    startOverSaid: (device: string, when: string) =>
      `Your Studental account started over on a new device: ${device}, on ${when}. Every other device was removed. Patient codes, appointments, procedures and courses are unchanged.`,
    startOverAsked: (device: string) => `Someone asked to start over your Studental account on ${device}. Your other devices would be removed.`,
  },
  devices: {
    errors: {
      unreadableNames: "This device's key couldn't be changed. Please try again later.",
      sealFailed: "This device couldn't confirm that its key came from one of your devices.",
      keyWontOpen: "This device's key can't be opened.",
    },
    add: {
      namesShow: "It's on your list in My Devices. If you ever lose it, remove it there.",
      alreadyAdded: "This device is already added.",
      howTo:
        "Adding a device is optional: your calendar and patient codes show here anyway. To add it, approve it from a device you already use: Account Settings → My Devices → Approve a Device. Then scan this code, or type the code under it.",
    },
    approve: {
      namesShow: "It's on your list in My Devices.",
      willSee: "It will be one of your devices. You can remove it any time.",
    },
    list: {
      intro: "The devices you added to your account. If you lose one, remove it here: that also logs it out.",
      removeBody: "It will be logged out.",
      relocking: "Removing…",
    },
    phoneBrowser: { namesInApp: "Devices are added from the installed app or a computer, not from a phone's browser." },
    banner: { onlyDevice: "Your calendar, patient codes and courses stay." },
    startOver: {
      namesFromNow: "It is your only device now.",
      item1: "Your old devices can't approve new ones any more.",
      confirmBody: "Every other device is removed and logged out. This can't be undone.",
    },
  },
};

export const he: SomeHebrew = {
  patients: {
    list: { exportHint: "שמירת קובץ עם קודים ותורים" },
    exportFile: { warning: "בקובץ הזה יש קודים וטיפולים של המטופלים שלך. יש לשמור אותו בפרטיות ולא לשלוח אותו לאף אחד." },
    delete: { deletes: (who: string) => `הפעולה תמחק את ${who} ואת התורים הקודמים. אי אפשר לבטל אותה.` },
  },
  calendar: {
    partnerSees: `השותף והמטופל רואים את זה: בלי הערות פרטיות. ${NO_DETAILS_HE}`,
    partnerSeesOnly: `השותף והמטופל רואים את זה: בלי הערות פרטיות. ${NO_DETAILS_HE}`,
    partnerIsMain: (name: string) => `${name} בתפקיד מטפל ראשי. המטופל שייך ל${name}.`,
    partnerOwns: (name: string) => `המטופל שייך ל${name}. את התור הזה אפשר לשנות רק מהחשבון של ${name}.`,
    newPatientSub: () => "יקבל קוד עם קביעת התור",
  },
  booking: { patientSees: `המטופל רואה את הכתובת ואת ההערה. ${NO_DETAILS_HE} גם לא קישורים.` },
  bookingPublic: { waiting: (first: string) => `הבקשה נשלחה. האישור יגיע מ${first}.` },
  home: { welcomeText: "האפליקציה שומרת מידע רגיש (קודי מטופלים וטיפולים)." },
  pwa: { whyInstall: (app: string) => `אפשר להתקין את ${app} כדי שייפתח במסך מלא מהסמל שלו, וכדי להוסיף תורים ליומן האישי ולקבל התראות.` },
  errors: { syncFailed: "אין חיבור לשרת. יש לנסות שוב." },
  settings: {
    deleteAccount: {
      item4: "המפתח של המכשיר הזה",
      formerPartner: "בתורים קודמים של השותפים יופיע במקומך \"שותף לשעבר\".",
    },
  },
  notices: {
    startOver: (device: string) =>
      `בוצעה התחלה מחדש בחשבון שלך${device ? ` (${device})` : ""}: המכשירים האחרים הוסרו. אם לא ביצעת את הפעולה הזו, יש לשנות את הסיסמה עכשיו.`,
  },
  email: {
    newDeviceSaid: (device: string, when: string) => `נוסף מכשיר חדש לחשבון Studental שלך: ${device}, בתאריך ${when}.`,
    startOverSubject: "בוצעה התחלה מחדש בחשבון Studental שלך",
    startOverSaid: (device: string, when: string) =>
      `בוצעה התחלה מחדש בחשבון Studental שלך, במכשיר חדש: ${device}, בתאריך ${when}. כל שאר המכשירים הוסרו. קודי מטופלים, תורים, טיפולים וקורסים לא השתנו.`,
    startOverAsked: (device: string) => `התקבלה בקשה להתחיל מחדש את חשבון Studental שלך (${device}). המכשירים האחרים יוסרו.`,
  },
  devices: {
    errors: {
      unreadableNames: "לא ניתן היה להחליף את המפתח של המכשיר הזה. יש לנסות שוב מאוחר יותר.",
      sealFailed: "המכשיר הזה לא הצליח לוודא שהמפתח שלו הגיע מאחד המכשירים שלך.",
      keyWontOpen: "אי אפשר לפתוח את המפתח של המכשיר הזה.",
    },
    add: {
      namesShow: "הוא מופיע ברשימה במכשירים שלי. אם הוא יאבד, אפשר להסיר אותו שם.",
      alreadyAdded: "המכשיר הזה כבר נוסף.",
      howTo:
        "לא חובה להוסיף מכשיר: היומן וקודי המטופלים מוצגים כאן בכל מקרה. כדי להוסיף אותו, יש לאשר אותו ממכשיר שכבר בשימוש: הגדרות חשבון ← המכשירים שלי ← אישור מכשיר. אחר כך לסרוק את הקוד הזה, או להקליד את הקוד שמתחתיו.",
    },
    approve: {
      namesShow: "הוא מופיע ברשימה במכשירים שלי.",
      willSee: "הוא יהיה אחד המכשירים שלך. אפשר להסיר אותו בכל זמן.",
    },
    list: {
      intro: "המכשירים שנוספו לחשבון שלך. אם מכשיר אבד, יש להסיר אותו כאן: כך הוא גם ינותק מהחשבון.",
      removeBody: "המכשיר ינותק מהחשבון.",
      relocking: "בהסרה…",
    },
    phoneBrowser: { namesInApp: "מוסיפים מכשירים מהאפליקציה המותקנת או ממחשב, לא מהדפדפן של הטלפון." },
    banner: { onlyDevice: "היומן, קודי המטופלים והקורסים נשארים." },
    startOver: {
      namesFromNow: "זה המכשיר היחיד שלך עכשיו.",
      item1: "המכשירים הקודמים לא יוכלו יותר לאשר מכשירים חדשים.",
      confirmBody: "כל שאר המכשירים יוסרו וינותקו. אי אפשר לבטל את זה.",
    },
  },
};
