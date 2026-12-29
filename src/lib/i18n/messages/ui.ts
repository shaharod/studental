/** Texts: ui (shared pieces: the date/time fields, the guide page). English is the source; Hebrew has exactly the same keys (see ../types.ts). */
import type { HebrewOf } from "../types";

export const en = {
  date: "Date",
  from: "From",
  to: "To",
  guideDownload: "Download the guide (PDF)",
  guideDownloadShort: "Download PDF",
};

export const he: HebrewOf<typeof en> = {
  date: "תאריך",
  from: "משעה",
  to: "עד שעה",
  guideDownload: "הורדת המדריך (PDF)",
  guideDownloadShort: "הורדת PDF",
};
