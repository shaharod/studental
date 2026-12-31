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
import { en } from "@/lib/i18n/messages/patients";

/** The file's words (t.patients.exportFile.sheet); English by default. */
export type ExportTexts = typeof en.exportFile.sheet;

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

const T = en.exportFile.sheet;
export const PATIENTS_SHEET = T.patients;
export const APPOINTMENTS_SHEET = T.appointments;
export const patientHeader = (t: ExportTexts) => [t.code, t.name, t.phone, t.next, t.last, t.pastVisits];
export const appointmentHeader = (t: ExportTexts) => [
  t.code,
  t.name,
  t.date,
  t.from,
  t.to,
  t.length,
  t.procedure,
  t.upcomingOrPast,
  t.you,
  t.partner,
  t.bookedOn,
  t.bookedBy,
];
/** Where the name and phone stand in the two headers above. */
const PATIENT_NAME_COLUMNS = [1, 2];
const APPOINTMENT_NAME_COLUMNS = [1];
export const PATIENT_HEADER = patientHeader(T);
export const APPOINTMENT_HEADER = appointmentHeader(T);

/** The two sheets' rows (header first). `now` splits upcoming from past. */
export function exportRows(
  patients: ExportPatient[],
  names: Map<string, LocalPatient>,
  now: Date,
  timeZone: string,
  t: ExportTexts = T,
  /** t.calendar.duration ("1h 30m"); English by default. */
  durationWords?: (h: number, m: number) => string,
  /** config patients.namesOn; off = no Name and Phone columns. */
  namesOn = true,
): { patients: string[][]; appointments: string[][] } {
  const role = (r: "main" | "assistant") => (r === "main" ? t.main : t.assisting);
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
        formatDuration(minutesBetween(v.start, v.end), durationWords),
        v.title ?? "",
        Date.parse(v.end) > nowMs ? t.upcoming : t.past,
        role(v.myRole),
        v.partner ? t.partnerWithRole(v.partner.fullName || v.partner.name, v.partner.role) : "",
        local(v.bookedAt).toFormat("yyyy-MM-dd"),
        v.bookedBy === "me" ? t.byMe : v.bookedByFullName || v.bookedBy,
      ]),
  );

  // Without names: the same rows minus the Name (and Phone) columns.
  const without = (rows: string[][], columns: number[]) => (namesOn ? rows : rows.map((r) => r.filter((_, i) => !columns.includes(i))));
  return {
    patients: without([patientHeader(t), ...patientRows], PATIENT_NAME_COLUMNS),
    appointments: without([appointmentHeader(t), ...appointmentRows], APPOINTMENT_NAME_COLUMNS),
  };
}

/** The Export file itself. */
export function exportWorkbook(rows: { patients: string[][]; appointments: string[][] }, t: ExportTexts = T, namesOn = true): Uint8Array {
  const without = (widths: number[], columns: number[]) => (namesOn ? widths : widths.filter((_, i) => !columns.includes(i)));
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
      sheet(t.patients, rows.patients, without([10, 24, 16, 18, 18, 12], PATIENT_NAME_COLUMNS)),
      sheet(t.appointments, rows.appointments, without([10, 24, 12, 8, 8, 10, 24, 16, 10, 22, 12, 14], APPOINTMENT_NAME_COLUMNS)),
    ],
    { lockStructure: false },
  );
}

/** "<prefix> 2026-12-12.xlsx", with the date in the app's time zone. */
export function exportFileName(prefix: string, now: Date, timeZone: string): string {
  return `${prefix} ${DateTime.fromJSDate(now, { zone: timeZone }).toFormat("yyyy-MM-dd")}.xlsx`;
}
