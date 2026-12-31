/**
 * Texts: legal (the words around the Privacy Policy and Terms pages, and the accept window). The
 * policy texts themselves are in src/lib/legal/texts.ts (one version per language: they are long
 * lists of paragraphs). English is the source; Hebrew has exactly the same keys (see ../types.ts).
 */
import type { HebrewOf } from "../types";

export const en = {
  privacy: "Privacy Policy",
  privacyShort: "Privacy",
  terms: "Terms",
  back: "Back",
  lastUpdated: (day: string) => `Last updated ${day}`,
  draft: "Draft: this text is being reviewed by a lawyer and may change before launch.",
  consentTitle: "Privacy Policy and Terms",
  consentBefore: "To keep using Studental, please read and accept our ",
  and: " and ",
  consentAfter: ".",
  accept: "I Accept",
  /** To tick before accepting, while patient names are off. */
  noDetailsRule: "I won't enter names, phone numbers, ID numbers or anything else that identifies a patient.",
  tickFirst: "Please tick the box first.",
  /** Patient names are back on: my devices first. */
  devicesTitle: "Check Your Devices",
  devicesText: "Patient names can be used again, and they show on every device below. Remove any device you don't use any more.",
  devicesOpen: "Open My Devices",
  devicesRule: "I checked: all of these devices are mine and I still use them.",
  logOut: "Log Out",
};

export const he: HebrewOf<typeof en> = {
  privacy: "מדיניות פרטיות",
  privacyShort: "פרטיות",
  terms: "תנאי שימוש",
  back: "חזרה",
  lastUpdated: (day: string) => `עודכן לאחרונה ${day}`,
  draft: "טיוטה: הטקסט נבדק על ידי עורך דין ועשוי להשתנות לפני ההשקה.",
  consentTitle: "מדיניות פרטיות ותנאי שימוש",
  consentBefore: "כדי להמשיך להשתמש ב-Studental, יש לקרוא ולאשר את ",
  and: " ואת ",
  consentAfter: ".",
  noDetailsRule: "לא אכתוב שמות, מספרי טלפון, מספרי זהות או כל פרט אחר שמזהה מטופל.",
  tickFirst: "יש לסמן קודם את התיבה.",
  devicesTitle: "בדיקת המכשירים",
  devicesText: "אפשר שוב להשתמש בשמות מטופלים, והם יוצגו בכל מכשיר ברשימה. יש להסיר כל מכשיר שכבר לא בשימוש.",
  devicesOpen: "פתיחת המכשירים שלי",
  devicesRule: "בדקתי: כל המכשירים האלה שלי ועדיין בשימוש.",
  accept: { m: "אני מסכים", f: "אני מסכימה", n: "אישור" },
  logOut: "התנתקות",
};
