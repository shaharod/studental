/**
 * Offline (O1): the device-copy keys of the patient screens (the warm-up uses the same ones).
 * Contract: docs/offline-contract.md.
 */
export const PATIENT_COPIES = {
  /** listMyPatientsWithVisits: my patients with their appointments (Export, Find Duplicates). */
  visits: "patients:list",
  /** listPatientCodes: the codes on my calendar (My Patients, pickers, a patient's page). */
  codes: "patients:codes",
  /** getPatientSync: whether sync is on for my account (the line under My Patients). */
  sync: "patients:sync",
} as const;
