/** Texts: schedule (week templates: list, editor, Apply). English is the source; Hebrew has exactly the same keys (see ../types.ts). */
import type { HebrewOf } from "../types";

export const en = {
  templates: "Templates",
  emptyText: 'A template is a week of open slots (e.g. "Semester A"). Apply it to a range of dates to open the same slots every week.',
  editNamed: (name: string) => `Edit ${name}`,
  deleteNamed: (name: string) => `Delete ${name}`,
  apply: "Apply",
  newTemplate: "New Template",
  maxTemplates: (n: number) => `You can keep at most ${n} templates.`,
  deleted: (name: string) => `${name} deleted.`,
  deleteTitle: "Delete Template?",
  deleteBody: (name: string) => `Delete ${name}? Slots it already filled in stay.`,

  // Editor
  saved: "Template saved.",
  savedNamed: (name: string) => `${name} saved.`,
  editTitle: "Edit Template",
  name: "Name",
  namePlaceholder: "Semester A",
  slotsEachWeek: "Open Slots Each Week",
  noRows: "No rows yet. Add one for each open slot of the week.",
  row: (n: number) => `Row ${n}`,
  day: "Day",
  from: "From",
  to: "To",
  deleteRow: "Delete row",
  addRow: "Add Row",
  maxRows: (n: number) => `A template can have at most ${n} rows.`,

  // Apply
  applyTitle: "Apply Template",
  applyText:
    "Every week in these dates gets the template's open slots. Past, booked and already open times are skipped; nothing is removed.",

  // Checks (lib/schedule/template-rows.ts)
  nameMax: (n: number) => `The name can be at most ${n} characters.`,
  addOneRow: "Add at least one row.",
  checkTimes: "Please check the times.",
  toAfterFrom: "Each row's To must be after its From.",
  /** `day` = the weekday's long name ("Sunday"). */
  overlap: (day: string) => `Two rows overlap on ${day}.`,
  rangeToBeforeFrom: "To must be on or after From.",
  rangeMaxDays: (n: number) => `At most ${n} days at a time.`,
  /** "7 slots added. 1 skipped (past, booked or already open)." */
  applyResult: (added: number, skipped: number) => {
    const a = added === 0 ? "No slots added." : added === 1 ? "1 slot added." : `${added} slots added.`;
    return skipped === 0 ? a : `${a} ${skipped} skipped (past, booked or already open).`;
  },
};

export const he: HebrewOf<typeof en> = {
  templates: "תבניות",
  emptyText: "תבנית היא שבוע של חלונות פנויים (למשל "סמסטר א׳"). אפשר להחיל אותה על טווח תאריכים כדי לפתוח את אותם חלונות בכל שבוע.",
  editNamed: (name: string) => `עריכת ${name}`,
  deleteNamed: (name: string) => `מחיקת ${name}`,
  apply: "החלה",
  newTemplate: "תבנית חדשה",
  maxTemplates: (n: number) => `אפשר לשמור עד ${n} תבניות.`,
  deleted: (name: string) => `${name} נמחקה.`,
  deleteTitle: "למחוק את התבנית?",
  deleteBody: (name: string) => `למחוק את ${name}? חלונות שכבר נוספו ממנה יישארו.`,

  saved: "התבנית נשמרה.",
  savedNamed: (name: string) => `${name} נשמרה.`,
  editTitle: "עריכת תבנית",
  name: "שם",
  namePlaceholder: "סמסטר א׳",
  slotsEachWeek: "חלונות פנויים בכל שבוע",
  noRows: "עדיין אין שורות. יש להוסיף שורה לכל חלון פנוי בשבוע.",
  row: (n: number) => `שורה ${n}`,
  day: "יום",
  from: "משעה",
  to: "עד שעה",
  deleteRow: "מחיקת שורה",
  addRow: "הוספת שורה",
  maxRows: (n: number) => `תבנית יכולה לכלול עד ${n} שורות.`,

  applyTitle: "החלת תבנית",
  applyText: "כל שבוע בתאריכים האלה יקבל את החלונות הפנויים של התבנית. זמנים שעברו, תפוסים או כבר פתוחים מדולגים; שום דבר לא נמחק.",

  nameMax: (n: number) => `השם יכול להכיל עד ${n} תווים.`,
  addOneRow: "יש להוסיף לפחות שורה אחת.",
  checkTimes: "יש לבדוק את השעות.",
  toAfterFrom: "בכל שורה, שעת הסיום צריכה להיות אחרי שעת ההתחלה.",
  overlap: (day: string) => `שתי שורות חופפות ב${day}.`,
  rangeToBeforeFrom: "תאריך הסיום צריך להיות באותו יום כמו תאריך ההתחלה או אחריו.",
  rangeMaxDays: (n: number) => `עד ${n} ימים בכל פעם.`,
  applyResult: (added: number, skipped: number) => {
    const a = added === 0 ? "לא נוספו חלונות." : added === 1 ? "נוסף חלון אחד." : `נוספו ${added} חלונות.`;
    return skipped === 0 ? a : `${a} ${skipped} דולגו (עברו, תפוסים או כבר פתוחים).`;
  },
};
