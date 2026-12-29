/** Texts: calendar (and words the booking dialogs share with it). English is the source; Hebrew has exactly the same keys (see ../types.ts). */
import type { HebrewOf } from "../types";

export const en = {
  with: "With",
  noPartner: "No partner",
  length: "Length",
  /** A length: "45 min", "1 h", "1 h 30 min". */
  duration: (h: number, m: number) => (h === 0 ? `${m} min` : m === 0 ? `${h} h` : `${h} h ${m} min`),
  nameInTitle: "The procedure looks like it contains a patient's name. Write the procedure only.",
};

export const he: HebrewOf<typeof en> = {
  with: "עם",
  noPartner: "בלי שותף",
  length: "משך",
  duration: (h: number, m: number) => (h === 0 ? `${m} דק׳` : m === 0 ? `${h} שע׳` : `${h} שע׳ ${m} דק׳`),
  nameInTitle: "נראה ששם הטיפול כולל שם של מטופל. יש לכתוב רק את הטיפול.",
};
