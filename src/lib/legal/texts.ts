/**
 * Privacy Policy and Terms (L3 pages; the wording comes from the L7 legal pack).
 * DRAFT: requires legal review before launch. When either text changes, bump legal.version in
 * app.config.ts (everyone is asked to accept again) and legal.updatedOn.
 *
 * `namesOn` = config patients.namesOn. While it is off, the paragraphs about patients say: codes only, no
 * names or phones anywhere, and the Terms forbid writing anything that identifies a patient.
 *
 * Each section: a heading and paragraphs. Plain text only (shown as-is, no HTML).
 */
export type LegalSection = { heading: string; paragraphs: string[] };
export type LegalText = { title: string; intro: string; sections: LegalSection[] };

import { en as legalEn } from "@/lib/i18n/messages/legal";
import type { Locale } from "@/lib/i18n/types";

/** @deprecated use t.legal.draft */
export const DRAFT_NOTICE = legalEn.draft;

export function privacyPolicy(contactEmail: string, locale: Locale, namesOn: boolean): LegalText {
  if (locale === "he") return privacyPolicyHe(contactEmail, namesOn);
  return {
    title: "Privacy Policy",
    intro:
      "Studental is a scheduling and progress app for dental students. This page explains what we keep, why, where, and what you can do about it.",
    sections: [
      {
        heading: "Who We Are",
        paragraphs: [
          `Studental is run by its developer as a small independent project. For anything about privacy or your data, write to ${contactEmail}.`,
        ],
      },
      {
        heading: "What We Keep",
        paragraphs: [
          "Your account: your first and last name, email, password (stored only as a secure hash), and when you accepted this policy.",
          "Your calendar and studies: open slots, appointments (time, procedure, role, which partner), courses, requirements and the procedures you log, week templates, booking links you create and the requests patients send through them.",
          namesOn
            ? "Patients: the server keeps only a random patient code. Patient names and phone numbers stay on your own devices. Between your devices they travel locked with a key that only your devices hold: we cannot read them."
            : "Patients: only a random code for each patient, with their appointments and procedures. We don't collect patient names, phone numbers or ID numbers: the app has no place to write them, and the server doesn't accept them. Who a code belongs to is known only to you, outside the app.",
          "Security records: logins, failed logins and other account events (with a random id for each device, never your password), kept to protect your account.",
        ],
      },
      {
        heading: "Why",
        paragraphs: [
          "To run the app for you and your partners: show your calendar, let partners plan patients together, let patients pick a time, and track your course requirements. We don't sell your data, show ads, or use it for anything else.",
        ],
      },
      {
        heading: "Where It Is Stored, and Who Helps Us",
        paragraphs: [
          "The database (Supabase) and the app (Vercel) run in Ireland, in the European Union. When switched on, Cloudflare checks that booking requests come from a person. Emails (confirmations, password resets, login alerts) are sent through Gmail and carry only your address and a link, never patient details.",
        ],
      },
      {
        heading: "Your Partners and Patients",
        paragraphs: [
          namesOn
            ? "Partners you link with see your name and the open slots you show them, and the appointments you share. They never see your patients' names."
            : "Partners you link with see your name and the open slots you show them, and the appointments you share. Patients show only as codes.",
          "A patient who opens the link you send sees your name, the length, address and note you wrote, and the times offered. Once the appointment is set, the page shows its date and time, the procedure and the patient's code, never a name or phone number. Anyone who has the link can see this, until the appointment is over or cancelled. Patients don't type anything; when they pick a time, it is saved as an appointment under their code.",
        ],
      },
      {
        heading: "How Long",
        paragraphs: [
          "Your data stays while you have an account. Security records are kept for up to 24 months. When you delete your account, everything of yours is removed from the server at once; any backup that contains it is overwritten within the backup period.",
        ],
      },
      {
        heading: "Your Rights",
        paragraphs: [
          "You can see and download your data (Account Settings → Download My Data), correct your name (Account Settings), and delete your account and everything of yours (Account Settings → Delete My Account).",
          `For anything else, or if something seems wrong, write to ${contactEmail}. You can also complain to the Privacy Protection Authority.`,
        ],
      },
    ],
  };
}

export function terms(contactEmail: string, locale: Locale, namesOn: boolean): LegalText {
  if (locale === "he") return termsHe(contactEmail, namesOn);
  return {
    title: "Terms",
    intro: "By creating an account you agree to these terms.",
    sections: [
      {
        heading: "A Tool for Students",
        paragraphs: [
          "Studental helps you plan appointments with partners and patients, and track your course requirements. It is not a medical record, and it gives no medical advice.",
        ],
      },
      {
        heading: "Your Patients' Details Are Your Responsibility",
        paragraphs: [
          namesOn
            ? "You decide which patients you add and what you write. Follow your school's and clinic's rules on patient information. Patient names and phones live on your devices: if you lose every device, they are gone, and we can't bring them back."
            : "Add patients by their code only. Don't write names, phone numbers, ID numbers or anything else that identifies a patient, anywhere in the app: not in titles, notes, addresses or procedures. Follow your school's and clinic's rules on patient information.",
        ],
      },
      {
        heading: "Use It Fairly",
        paragraphs: [
          "Use your real name, keep your password to yourself, don't put web addresses or anything misleading in booking links, and don't use the app to bother or deceive anyone. We may close accounts that do.",
        ],
      },
      {
        heading: "No Guarantees",
        paragraphs: [
          "We work to keep Studental available and safe, but it is offered as is. Keep your own copy of anything you can't afford to lose (Download My Data, Export to Excel).",
        ],
      },
      {
        heading: "Changes and Contact",
        paragraphs: [
          "When these terms or the Privacy Policy change, the app asks you to accept the new version.",
          `Questions: ${contactEmail}.`,
        ],
      },
    ],
  };
}

/* ----- Hebrew (a translation of the English draft above; the English is the source). ----- */

function privacyPolicyHe(contactEmail: string, namesOn: boolean): LegalText {
  return {
    title: "מדיניות פרטיות",
    intro:
      "Studental הוא כלי לתיאום תורים ולמעקב התקדמות לסטודנטים לרפואת שיניים. הדף הזה מסביר מה נשמר, למה, איפה, ומה אפשר לעשות בנושא.",
    sections: [
      {
        heading: "מי אנחנו",
        paragraphs: [
          `את Studental מפעיל המפתח שלו כפרויקט עצמאי קטן. בכל נושא של פרטיות או נתונים, אפשר לכתוב אל ${contactEmail}.`,
        ],
      },
      {
        heading: "מה נשמר",
        paragraphs: [
          "החשבון: שם פרטי ושם משפחה, אימייל, סיסמה (נשמרת רק כגיבוב מאובטח), ומתי המדיניות הזו אושרה.",
          "היומן והלימודים: חלונות פנויים, תורים (שעה, טיפול, תפקיד, איזה שותף), קורסים, דרישות והטיפולים שנרשמו, תבניות שבועיות, קישורים לקביעת תור והבקשות שמטופלים שולחים דרכם.",
          namesOn
            ? "מטופלים: השרת שומר רק קוד מטופל אקראי. שמות ומספרי טלפון של מטופלים נשארים במכשירים שלך. בין המכשירים שלך הם עוברים נעולים במפתח שרק המכשירים שלך מחזיקים: אנחנו לא יכולים לקרוא אותם."
            : "מטופלים: רק קוד אקראי לכל מטופל, עם התורים והטיפולים שלו. אנחנו לא אוספים שמות, מספרי טלפון או מספרי זהות של מטופלים: אין באפליקציה מקום לכתוב אותם, והשרת לא מקבל אותם. רק לך ידוע למי שייך כל קוד, מחוץ לאפליקציה.",
          "רישומי אבטחה: התחברויות, ניסיונות התחברות שנכשלו ואירועי חשבון אחרים (עם מזהה אקראי לכל מכשיר, אף פעם לא הסיסמה), כדי להגן על החשבון.",
        ],
      },
      {
        heading: "למה",
        paragraphs: [
          "כדי להפעיל את האפליקציה עבורך ועבור השותפים: להציג את היומן, לאפשר לשותפים לתכנן מטופלים יחד, לאפשר למטופלים לבחור זמן, ולעקוב אחרי דרישות הקורסים. אנחנו לא מוכרים את הנתונים, לא מציגים פרסומות ולא משתמשים בהם לשום דבר אחר.",
        ],
      },
      {
        heading: "איפה הנתונים נשמרים, ומי עוזר לנו",
        paragraphs: [
          "מסד הנתונים (Supabase) והאפליקציה (Vercel) פועלים באירלנד, באיחוד האירופי. כשהבדיקה מופעלת, Cloudflare בודקת שבקשות תור מגיעות מאדם. אימיילים (אישורים, איפוס סיסמה, התראות התחברות) נשלחים דרך Gmail ומכילים רק את הכתובת וקישור, אף פעם לא פרטי מטופלים.",
        ],
      },
      {
        heading: "השותפים והמטופלים",
        paragraphs: [
          namesOn
            ? "שותפים שמקושרים אליך רואים את השם שלך, את החלונות הפנויים שבחרת להציג להם ואת התורים המשותפים. הם אף פעם לא רואים שמות של מטופלים שלך."
            : "שותפים שמקושרים אליך רואים את השם שלך, את החלונות הפנויים שבחרת להציג להם ואת התורים המשותפים. מטופלים מוצגים רק כקודים.",
          "מטופל שפותח קישור ששלחת רואה את השם שלך, את משך התור, את הכתובת וההערה שכתבת, ואת הזמנים המוצעים. אחרי שהתור נקבע, הדף מציג את המועד, את הטיפול ואת קוד המטופל, אף פעם לא שם או מספר טלפון. כל מי שהקישור אצלו יכול לראות את הפרטים האלה, עד שהתור מסתיים או מתבטל. המטופל לא מקליד כלום; מועד שנבחר נשמר כתור תחת הקוד של המטופל.",
        ],
      },
      {
        heading: "לכמה זמן",
        paragraphs: [
          "הנתונים נשמרים כל עוד יש לך חשבון. רישומי אבטחה נשמרים עד 24 חודשים. במחיקת החשבון, כל מה ששייך לך נמחק מהשרת מיד; גיבוי שמכיל אותו נדרס בתוך תקופת הגיבוי.",
        ],
      },
      {
        heading: "הזכויות שלך",
        paragraphs: [
          "אפשר לראות ולהוריד את הנתונים (הגדרות חשבון ← הורדת הנתונים שלי), לתקן את השם (הגדרות חשבון), ולמחוק את החשבון ואת כל מה ששייך לך (הגדרות חשבון ← מחיקת החשבון שלי).",
          `לכל דבר אחר, או אם משהו נראה לא תקין, אפשר לכתוב אל ${contactEmail}. אפשר גם להגיש תלונה לרשות להגנת הפרטיות.`,
        ],
      },
    ],
  };
}

function termsHe(contactEmail: string, namesOn: boolean): LegalText {
  return {
    title: "תנאי שימוש",
    intro: "יצירת חשבון היא הסכמה לתנאים האלה.",
    sections: [
      {
        heading: "כלי לסטודנטים",
        paragraphs: [
          "Studental עוזר לתכנן תורים עם שותפים ומטופלים ולעקוב אחרי דרישות הקורסים. הוא אינו רשומה רפואית ואינו נותן ייעוץ רפואי.",
        ],
      },
      {
        heading: "פרטי המטופלים באחריותך",
        paragraphs: [
          namesOn
            ? "ההחלטה אילו מטופלים להוסיף ומה לכתוב היא שלך. יש לפעול לפי הכללים של בית הספר והמרפאה לגבי מידע על מטופלים. שמות וטלפונים של מטופלים נמצאים במכשירים שלך: אם כל המכשירים יאבדו, גם הם יאבדו, ואנחנו לא יכולים לשחזר אותם."
            : "יש להוסיף מטופלים לפי קוד בלבד. אין לכתוב שמות, מספרי טלפון, מספרי זהות או כל פרט אחר שמזהה מטופל בשום מקום באפליקציה: לא בכותרות, לא בהערות, לא בכתובות ולא בטיפולים. יש לפעול לפי הכללים של בית הספר והמרפאה לגבי מידע על מטופלים.",
        ],
      },
      {
        heading: "שימוש הוגן",
        paragraphs: [
          "יש להשתמש בשם האמיתי, לשמור את הסיסמה לעצמך, לא לכתוב כתובות אינטרנט או כל דבר מטעה בקישורים לקביעת תור, ולא להשתמש באפליקציה כדי להטריד או להטעות אף אחד. אנחנו עשויים לסגור חשבונות שעושים זאת.",
        ],
      },
      {
        heading: "בלי התחייבות",
        paragraphs: [
          "אנחנו עושים מאמץ לשמור על Studental זמין ובטוח, אבל הוא מוצע כמו שהוא. כדאי לשמור עותק משלך של כל מה שאסור שיאבד (הורדת הנתונים שלי, ייצוא לאקסל).",
        ],
      },
      {
        heading: "שינויים ויצירת קשר",
        paragraphs: [
          "כשהתנאים האלה או מדיניות הפרטיות משתנים, האפליקציה מבקשת לאשר את הגרסה החדשה.",
          `שאלות: ${contactEmail}.`,
        ],
      },
    ],
  };
}
