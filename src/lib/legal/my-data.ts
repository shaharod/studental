/**
 * Download My Data (L3): the server's part (my_data_export, migration 28) + patient names and
 * phones from THIS device (the server never has them). Pure functions, so they're easy to test.
 */
export type LocalName = { code: string; name: string; phone: string };

type Row = Record<string, unknown>;

export const MY_DATA_NOTE =
  "Everything Studental keeps about you on its server, plus patient names and phones from this device (the server never has them). Patients this device doesn't know show only their code.";

/** The same while patient names are off (config patients.namesOn). */
export const MY_DATA_NOTE_CODES = "Everything Studental keeps about you on its server. Patients show only their code.";

/** Adds patientName (and, for my patients, phone) wherever a patient code appears. */
export function withLocalNames(server: Record<string, unknown>, local: LocalName[], exportedAt: Date, namesOn = true): Record<string, unknown> {
  const byCode = new Map(local.map((p) => [p.code, p]));
  const nameRows = (rows: unknown): Row[] =>
    Array.isArray(rows)
      ? (rows as Row[]).map((r) => {
          const p = typeof r.patientCode === "string" ? byCode.get(r.patientCode) : undefined;
          return p ? { ...r, patientName: p.name } : r;
        })
      : [];
  const patients = Array.isArray(server.patients)
    ? (server.patients as Row[]).map((r) => {
        const p = typeof r.code === "string" ? byCode.get(r.code) : undefined;
        return p ? { ...r, name: p.name, phone: p.phone } : r;
      })
    : [];
  return {
    about: { app: "Studental", exportedAt: exportedAt.toISOString(), note: namesOn ? MY_DATA_NOTE : MY_DATA_NOTE_CODES },
    ...server,
    patients,
    appointments: nameRows(server.appointments),
    bookingLinks: nameRows(server.bookingLinks),
    bookingRequests: nameRows(server.bookingRequests),
  };
}

/** "<prefix> 2026-12-22.json", with the date in the app's time zone. */
export function myDataFileName(prefix: string, now: Date, timeZone: string): string {
  const day = new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).format(now);
  return `${prefix} ${day}.json`;
}
