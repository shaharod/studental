/**
 * Offline (O1): fills the device's saved data while online, so the screens work offline even if
 * not opened: the calendar weeks weeksBack..weeksAhead (one server request, saved per week) and
 * the patients list. The same keys as the screens. Quiet: errors are ignored.
 * Owner: offline-screens. Called by offline-engine (ConnectionProvider, with its settings) once per app start while online.
 */
import { loadWeeks, weeksToKeep } from "@/components/calendar/offline-weeks";
import { PATIENT_COPIES } from "@/components/patients/offline-keys";
import { withOfflineCopy } from "@/lib/offline/copy";
import type { OfflineSettings } from "@/lib/offline/types";
import { fetchCalendar, listPatientCodes } from "@/server/calendar/actions";
import { listMyPatientsWithVisits } from "@/server/patients/patient-actions";

export async function warmOfflineData(userId: string, settings: OfflineSettings): Promise<void> {
  // One after another: server actions run one at a time anyway.
  const steps = [
    () => loadWeeks(userId, weeksToKeep(Date.now(), settings), settings.timeZone, fetchCalendar),
    () => withOfflineCopy(userId, PATIENT_COPIES.codes, listPatientCodes),
    () => withOfflineCopy(userId, PATIENT_COPIES.visits, listMyPatientsWithVisits),
  ];
  for (const step of steps) {
    try {
      await step();
    } catch {
      // quiet: the screens load these themselves when opened
    }
  }
}
