import { DateTime } from "luxon";
import { describe, expect, it } from "vitest";
import { appConfig } from "@/config/app.config";
import type { LocalPatient } from "./backup";
import {
  APPOINTMENT_HEADER,
  APPOINTMENTS_SHEET,
  exportFileName,
  exportRows,
  exportWorkbook,
  PATIENT_HEADER,
  PATIENTS_SHEET,
  type ExportPatient,
  type ExportVisit,
} from "./export";
import { readXlsx } from "./xlsx";

const { timeZone } = appConfig.calendar;
const { exportFilePrefix, codePrefix } = appConfig.patients;
const at = (day: number, time: string) => DateTime.fromISO(`2030-01-${String(day).padStart(2, "0")}T${time}`, { zone: timeZone }).toISO()!;
const now = new Date(at(10, "12:00"));

function visit(day: number, from: string, to: string, extra: Partial<ExportVisit> = {}): ExportVisit {
  return { start: at(day, from), end: at(day, to), title: "Filling", myRole: "main", partner: null, bookedAt: at(1, "08:00"), bookedBy: "me", ...extra };
}

const owen: ExportPatient = {
  id: "p-owen",
  code: `${codePrefix}NOA1`,
  visits: [
    visit(12, "09:00", "10:00", { title: "Checkup", partner: { name: "Meredith", role: "assistant" } }), // upcoming
    visit(3, "09:00", "09:45"), // past
    visit(5, "11:00", "12:30", { bookedBy: "Meredith" }), // past, the latest one
  ],
};
const avi: ExportPatient = { id: "p-avi", code: `${codePrefix}AVI1`, visits: [] };
const unnamed: ExportPatient = { id: "p-x", code: `${codePrefix}AAA1`, visits: [visit(11, "08:00", "09:00")] };
const names = new Map<string, LocalPatient>([
  ["p-owen", { patientId: "p-owen", code: owen.code, name: "Owen", phone: "050-1234567", updatedAt: 1 }],
  ["p-avi", { patientId: "p-avi", code: avi.code, name: "Avi", phone: "", updatedAt: 1 }],
]);

describe("exportRows", () => {
  const rows = exportRows([owen, unnamed, avi], names, now, timeZone);

  it("lists patients by name, those without a name on this device last", () => {
    expect(rows.patients[0]).toEqual(PATIENT_HEADER);
    expect(rows.patients.slice(1).map((r) => r[1])).toEqual(["Avi", "Owen", ""]);
  });

  it("gives the next and last appointment and the number of past visits", () => {
    const row = rows.patients.find((r) => r[0] === owen.code)!;
    expect(row).toEqual([owen.code, "Owen", "050-1234567", "2030-01-12 09:00", "2030-01-05 11:00", "2"]);
    expect(rows.patients.find((r) => r[0] === avi.code)!.slice(3)).toEqual(["", "", "0"]);
  });

  it("lists appointments grouped by patient in the same order, oldest first, with the box's facts", () => {
    expect(rows.appointments[0]).toEqual(APPOINTMENT_HEADER);
    expect(rows.appointments.slice(1).map((r) => [r[0], r[2]])).toEqual([
      [owen.code, "2030-01-03"],
      [owen.code, "2030-01-05"],
      [owen.code, "2030-01-12"],
      [unnamed.code, "2030-01-11"],
    ]);
    const upcoming = rows.appointments.find((r) => r[2] === "2030-01-12")!;
    expect(upcoming).toEqual([owen.code, "Owen", "2030-01-12", "09:00", "10:00", "1 h", "Checkup", "Upcoming", "Main", "Meredith (assisting)", "2030-01-01", "You"]);
    const past = rows.appointments.find((r) => r[2] === "2030-01-05")!;
    expect([past[5], past[7], past[9], past[11]]).toEqual(["1 h 30 min", "Past", "", "Meredith"]);
  });
});

describe("exportWorkbook", () => {
  it("has the two sheets, readable back, and isn't locked", () => {
    const rows = exportRows([owen, avi], names, now, timeZone);
    const sheets = readXlsx(exportWorkbook(rows));
    expect([...sheets.keys()]).toEqual([PATIENTS_SHEET, APPOINTMENTS_SHEET]);
    expect(sheets.get(PATIENTS_SHEET)).toEqual(rows.patients);
    expect(sheets.get(APPOINTMENTS_SHEET)).toEqual(rows.appointments);
  });
});

describe("export while patient names are off", () => {
  const all = exportRows([owen, avi], names, now, timeZone);
  const off = exportRows([owen, avi], new Map(), now, timeZone, undefined, undefined, false);
  it("has no Name and Phone columns; everything else is there", () => {
    expect(off.patients[0]).toEqual(PATIENT_HEADER.filter((_, i) => i !== 1 && i !== 2));
    expect(off.appointments[0]).toEqual(APPOINTMENT_HEADER.filter((_, i) => i !== 1));
    expect(off.appointments).toHaveLength(all.appointments.length);
    expect(off.patients.find((r) => r[0] === owen.code)).toEqual([owen.code, "2030-01-12 09:00", "2030-01-05 11:00", "2"]);
  });
  it("makes a readable file", () => {
    expect(() => readXlsx(exportWorkbook(off, undefined, false))).not.toThrow();
  });
});

describe("exportFileName", () => {
  it("is the prefix and the date in the app's time zone", () => {
    expect(exportFileName(exportFilePrefix, now, timeZone)).toBe(`${exportFilePrefix} 2030-01-10.xlsx`);
  });
});
