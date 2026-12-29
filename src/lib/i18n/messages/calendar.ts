/** Texts: calendar (and words the booking dialogs share with it). English is the source; Hebrew has exactly the same keys (see ../types.ts). */
import type { HebrewOf } from "../types";

export const en = {
  with: "With",
  noPartner: "No partner",
  length: "Length",
  /** A length: "45 min", "1 h", "1 h 30 min". */
  duration: (h: number, m: number) => (h === 0 ? `${m} min` : m === 0 ? `${h} h` : `${h} h ${m} min`),
  nameInTitle: "The procedure looks like it contains a patient's name. Write the procedure only.",

  // Blocks on the calendar (lib/calendar/events.ts)
  /** My open slot on the free-time screen. */
  open: "Open",
  /** A partner's open time I could match: "Lexie is open", "Lexie and Owen are open". */
  isOpen: (names: string, many: boolean) => `${names} ${many ? "are" : "is"} open`,
  /** An appointment booked before titles existed. */
  noTitle: "Appointment",
  personal: "Personal",
  /** Under the title: who is with me. */
  assistingName: (name: string) => `Assisting ${name}`,
  withName: (name: string) => `with ${name}`,
  /** Who sees my open slot. */
  visibleTo: (who: string) => `Visible to: ${who}`,
  everyone: "Everyone",
  onlyMe: "Only me",
};

export const he: HebrewOf<typeof en> = {
  with: "עם",
  noPartner: "בלי שותף",
  length: "משך",
  duration: (h: number, m: number) => (h === 0 ? `${m} דק׳` : m === 0 ? `${h} שע׳` : `${h} שע׳ ${m} דק׳`),
  nameInTitle: "נראה ששם הטיפול כולל שם של מטופל. יש לכתוב רק את הטיפול.",

  open: "פנוי",
  isOpen: (names: string) => `זמן פנוי של ${names}`,
  noTitle: "תור",
  personal: "אישי",
  assistingName: (name: string) => ({ m: `מסייע ל${name}`, f: `מסייעת ל${name}`, n: `בסיוע ל${name}` }),
  withName: (name: string) => `עם ${name}`,
  visibleTo: (who: string) => `גלוי ל: ${who}`,
  everyone: "כולם",
  onlyMe: "רק לי",
};
