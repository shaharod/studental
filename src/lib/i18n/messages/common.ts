/**
 * Texts: small words used all over the app (buttons and states). English is the source; Hebrew has
 * exactly the same keys. Buttons in Hebrew use the neutral infinitive ("לשמור"), which needs no
 * male/female form. Ask hebrew-lead to add a word here.
 */
import type { HebrewOf } from "../types";

export const en = {
  save: "Save",
  cancel: "Cancel",
  close: "Close",
  back: "Back",
  delete: "Delete",
  edit: "Edit",
  done: "Done",
  ok: "OK",
  yes: "Yes",
  no: "No",
  retry: "Try Again",
  loading: "Loading…",
  saving: "Saving…",
  requiredMissing: "Please fill in all required fields.",
  serverUnreachable: "Couldn't reach the server. Please try again.",
  /** "A and B", "A, B and C". */
  joinNames: (names: string[]) =>
    names.length <= 1 ? (names[0] ?? "") : `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`,
};

export const he: HebrewOf<typeof en> = {
  save: "שמירה",
  cancel: "ביטול",
  close: "סגירה",
  back: "חזרה",
  delete: "מחיקה",
  edit: "עריכה",
  done: "סיום",
  ok: "אישור",
  yes: "כן",
  no: "לא",
  retry: "לנסות שוב",
  loading: "בטעינה…",
  saving: "בשמירה…",
  requiredMissing: "יש למלא את כל שדות החובה.",
  serverUnreachable: "אין חיבור לשרת. יש לנסות שוב.",
  joinNames: (names: string[]) =>
    names.length <= 1 ? (names[0] ?? "") : `${names.slice(0, -1).join(", ")} ו${names[names.length - 1]}`,
};
