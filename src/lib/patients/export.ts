/**
 * The Export file (My Patients → Export, stage B4): a readable Excel copy of the Patients tab.
 *
 *   - sheet "Patients": one row per patient, by name: Code, Name, Phone, Next appointment,
 *     Last appointment, Past visits.
 *   - sheet "Appointments": one row per appointment (cancelled ones left out, as on the
 *     patient page), grouped by patient in the same order, oldest first: the facts of the
 *     patient page's appointment box.
 *
 * Export only: nothing reads this file back. It isn't locked, so it can be sorted and edited.
 * Built in the browser: names and phones come from this device and never reach the server.
 */
import { DateTime } from "luxon";
import { formatDuration, minutesBetween } from "@/lib/calendar/time";
import type { LocalPatient } from "./backup";
import { buildXlsx, type SheetSpec } from "./xlsx";

/** One appointment, as the patient page has it (see server/patients/patient-actions.ts). */
export type ExportVisit = {
  start: string;
  end: string;
  title: string | null;
  myRole: "main" | "assistant";
  /** name = first name; fullName (first + last) is what the file shows, if known. */
  partner: { name: string; fullName?: string; role: "main" | "assistant" } | null;
  bookedAt: string;
  bookedBy: "me" | string;
  bookedByFullName?: string;
};
export type ExportPatient = { id: string; code: string; visits: ExportVisit[] };

export const PATIENTS_SHEET = "Patients";
export const APPOINTMENTS_SHEET = "Appointments";
export const PATIENT_HEADER = ["Code", "Name", "Phone", "Next appointment", "Last appointment", "Past visits"];
export const APPOINTMENT_HEADER = [
  "Code",
  "Name",
  "Date",
  "From",
  "To",
  "Length",
  "Procedure",
  "Upcoming or past",
  "You",
  "Partner",
  "Booked on",
  "Booked by",
];

const role = (r: "main" | "assistant") => (r === "main" ? "Main" : "Assisting");

/** The two sheets' rows (header first). `now` splits upcoming from past. */
export function exportRows(
  patients: ExportPatient[],
  names: Map<string, LocalPatient>,
  now: Date,
  timeZone: string,
): { patients: string[][]; appointments: string[][] } {
  const nowMs = now.getTime();
  const local = (iso: string) => DateTime.fromISO(iso, { zone: timeZone });
  // Dates as 2026-12-14 and times as 09:00: they sort correctly in Excel's filter.
  const dateTime = (iso: string) => local(iso).toFormat("yyyy-MM-dd HH:mm");
  const nameOf = (p: ExportPatient) => names.get(p.id)?.name ?? "";

  // By name (patients with no name on this device last), then by code.
  const sorted = [...patients].sort(
    (a, b) =>
      Number(!nameOf(a)) - Number(!nameOf(b)) || nameOf(a).localeCompare(nameOf(b)) || a.code.localeCompare(b.code),
  );

  const patientRows = sorted.map((p) => {
    const visits = [...p.visits].sort((a, b) => Date.parse(a.start) - Date.parse(b.start));
    const next = visits.find((v) => Date.parse(v.end) > nowMs);
    const past = visits.filter((v) => Date.parse(v.end) <= nowMs);
    const last = past.at(-1);
    return [
      p.code,
      nameOf(p),
      names.get(p.id)?.phone ?? "",
      next ? dateTime(next.start) : "",
      last ? dateTime(last.start) : "",
      String(past.length),
    ];
  });

  const appointmentRows = sorted.flatMap((p) =>
    [...p.visits]
      .sort((a, b) => Date.parse(a.start) - Date.parse(b.start))
      .map((v) => [
        p.code,
        nameOf(p),
        local(v.start).toFormat("yyyy-MM-dd"),
        local(v.start).toFormat("HH:mm"),
        local(v.end).toFormat("HH:mm"),
        formatDuration(minutesBetween(v.start, v.end)),
        v.title ?? "",
        Date.parse(v.end) > nowMs ? "Upcoming" : "Past",
        role(v.myRole),
        v.partner ? `${v.partner.fullName || v.partner.name} (${role(v.partner.role).toLowerCase()})` : "",
        local(v.bookedAt).toFormat("yyyy-MM-dd"),
        v.bookedBy === "me" ? "You" : v.bookedByFullName || v.bookedBy,
      ]),
  );

  return { patients: [PATIENT_HEADER, ...patientRows], appointments: [APPOINTMENT_HEADER, ...appointmentRows] };
}

/** The Export file itself. */
export function exportWorkbook(rows: { patients: string[][]; appointments: string[][] }): Uint8Array {
  const sheet = (name: string, data: string[][], widths: number[]): SheetSpec => ({
    name,
    rows: data,
    widths,
    boldHeader: true,
    freezeHeader: true,
    autoFilter: true,
  });
  return buildXlsx(
    [
      sheet(PATIENTS_SHEET, rows.patients, [10, 24, 16, 18, 18, 12]),
      sheet(APPOINTMENTS_SHEET, rows.appointments, [10, 24, 12, 8, 8, 10, 24, 16, 10, 22, 12, 14]),
    ],
    { lockStructure: false },
  );
}

/** "<prefix> 2026-12-12.xlsx", with the date in the app's time zone. */
export function exportFileName(prefix: string, now: Date, timeZone: string): string {
  return `${prefix} ${DateTime.fromJSDate(now, { zone: timeZone }).toFormat("yyyy-MM-dd")}.xlsx`;
}
