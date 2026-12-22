/**
 * Offline (O1): fills the device's saved data while online, so the screens work offline even if
 * not opened: the calendar weeks weeksBack..weeksAhead (one server request, saved per week) and
 * the patients list and the Inbox (M2-H: Approve / Decline offline without opening it first); and it lists every patient and course page for the engine to save. The same keys as the screens. Quiet: errors are ignored.
 * Owner: offline-screens. Called by offline-engine (ConnectionProvider, with its settings) once per app start while online.
 */
import { loadWeeks, weeksToKeep } from "@/components/calendar/offline-weeks";
import { PATIENT_COPIES } from "@/components/patients/offline-keys";
import { courseRoute, patientRoute } from "@/lib/app-routes";
import { withOfflineCopy } from "@/lib/offline/copy";
import type { OfflineSettings } from "@/lib/offline/types";
import { fetchCalendar, listPatientCodes } from "@/server/calendar/actions";
import { getCoursesData } from "@/server/courses/actions";
import { listMyPatientsWithVisits } from "@/server/patients/patient-actions";
import { listInbox } from "@/server/inbox/actions";

/**
 * Also returns the single pages to save for offline (every one of my patients' pages and every
 * course page, archived too; at most settings.warmMaxPages). The engine saves them one by one.
 */
export async function warmOfflineData(userId: string, settings: OfflineSettings): Promise<string[]> {
  const pages: string[] = [];
  // One after another: server actions run one at a time anyway.
  const steps = [
    () => loadWeeks(userId, weeksToKeep(Date.now(), settings), settings.timeZone, fetchCalendar),
    () => withOfflineCopy(userId, PATIENT_COPIES.codes, listPatientCodes),
    () => withOfflineCopy(userId, "inbox", listInbox),
    async () => {
      const r = await withOfflineCopy(userId, PATIENT_COPIES.visits, listMyPatientsWithVisits);
      if (r.ok && r.savedAt === null) pages.push(...r.data.map((p) => patientRoute(p.code)));
    },
    async () => {
      const r = await getCoursesData();
      if (r.ok) pages.push(...r.data.courses.map((c) => courseRoute(c.id)));
    },
  ];
  for (const step of steps) {
    try {
      await step();
    } catch {
      // quiet: the screens load these themselves when opened
    }
  }
  return pages.slice(0, settings.warmMaxPages);
}
