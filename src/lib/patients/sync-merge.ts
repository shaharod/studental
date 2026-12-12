/**
 * Bringing this device and the server together (Revision 3), after the server's locked
 * copies were unlocked on this device. Pure logic, no server or storage here.
 *
 * For each patient, the copy changed most recently wins (the `updatedAt` inside the
 * locked details, set by the device that made the change). Then:
 *   - this device keeps the merged list;
 *   - copies the server lacks, or has in an older version, are sent back up.
 */
import { mergePatients, type LocalPatient } from "./backup";

export function planSync(current: LocalPatient[], fromServer: LocalPatient[]) {
  const merged = mergePatients(current, fromServer);
  const onServer = new Map(fromServer.map((p) => [p.patientId, p.updatedAt]));
  const toSend = merged.patients.filter((p) => (onServer.get(p.patientId) ?? -1) < p.updatedAt);
  return { patients: merged.patients, added: merged.added, updated: merged.updated, toSend };
}
