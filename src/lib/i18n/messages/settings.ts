/** Texts: Account Settings (he-ui-b fills the rest; hebrew-lead owns the `language` part). */
import type { HebrewOf } from "../types";

export const en = {
  language: {
    row: "Language",
    title: "Language",
    english: "English",
    hebrew: "עברית",
    addressAs: "Address Me As",
    addressAsHint: "Hebrew uses different words for men and women. Choose how the app speaks to you.",
    male: "Male",
    female: "Female",
    notChosen: "Not Chosen",
    saveFailed: "Couldn't save. Please try again.",
  },
};

export const he: HebrewOf<typeof en> = {
  language: {
    row: "שפה",
    title: "שפה",
    english: "English",
    hebrew: "עברית",
    addressAs: "איך לפנות אליי",
    addressAsHint: "בעברית יש מילים שונות לגברים ולנשים. אפשר לבחור איך האפליקציה תפנה אליך.",
    male: "בלשון זכר",
    female: "בלשון נקבה",
    notChosen: "לא נבחר",
    saveFailed: "השמירה נכשלה. יש לנסות שוב.",
  },
};
