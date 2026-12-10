import { describe, expect, it } from "vitest";
import { appConfig } from "@/config/app.config";
import { strFromU8, strToU8, unzipSync, zipSync } from "fflate";
import {
  backupFileName,
  backupWorkbook,
  makeBackup,
  mergePatients,
  parseBackup,
  parseBackupFile,
  type LocalPatient,
} from "./backup";

const USER = "11111111-1111-4111-8111-111111111111";
const OTHER = "22222222-2222-4222-8222-222222222222";
const p = (n: number, updatedAt: number, name = `Name ${n}`): LocalPatient => ({
  patientId: `00000000-0000-4000-8000-00000000000${n}`,
  code: `${appConfig.patients.codePrefix}${n}`,
  name,
  phone: "",
  updatedAt,
});

describe("patient backup file", () => {
  it("round-trips", () => {
    const backup = makeBackup(USER, [p(1, 1), p(2, 2)], new Date());
    const parsed = parseBackup(JSON.stringify(backup), USER);
    expect(parsed.ok && parsed.backup.patients).toHaveLength(2);
  });
  it("refuses another account's backup", () => {
    const text = JSON.stringify(makeBackup(OTHER, [p(1, 1)], new Date()));
    expect(parseBackup(text, USER)).toMatchObject({ ok: false, error: expect.stringMatching(/different account/) });
  });
  it("refuses files that aren't backups", () => {
    expect(parseBackup("{}", USER).ok).toBe(false);
    expect(parseBackup("not json", USER).ok).toBe(false);
  });
  it("names the file with the configured prefix and the local date", () => {
    const { timeZone } = appConfig.calendar;
    const now = new Date();
    const localDate = new Intl.DateTimeFormat("en-CA", { timeZone }).format(now);
    expect(backupFileName(appConfig.patients.backupFilePrefix, now, timeZone)).toBe(
      `${appConfig.patients.backupFilePrefix}-${localDate}.xlsx`,
    );
  });
});

describe("mergePatients", () => {
  it("adds new patients and keeps the newer copy of existing ones", () => {
    const current = [p(1, 5, "Current"), p(2, 5, "Kept")];
    const incoming = [p(1, 9, "Newer"), p(2, 1, "Older"), p(3, 1)];
    const r = mergePatients(current, incoming);
    expect(r.added).toBe(1);
    expect(r.updated).toBe(1);
    const byCode = Object.fromEntries(r.patients.map((x) => [x.code, x.name]));
    expect(byCode[p(1, 0).code]).toBe("Newer");
    expect(byCode[p(2, 0).code]).toBe("Kept");
  });
});

describe("Excel backup file", () => {
  const patients = [p(1, 1, "דנה כהן"), { ...p(2, 2, ""), phone: "0501234567" }];
  const file = () => backupWorkbook(makeBackup(USER, patients, new Date()), "random-lock");
  /** Changes one file inside the .xlsx (as if someone edited it), keeping the rest. */
  const tamper = (bytes: Uint8Array, path: string, change: (xml: string) => string) => {
    const files = unzipSync(bytes);
    files[path] = strToU8(change(strFromU8(files[path])));
    return zipSync(files);
  };

  it("round-trips, keeping phones' leading zeros and Hebrew names", () => {
    const parsed = parseBackupFile(file(), USER);
    expect(parsed.ok && parsed.backup.patients).toEqual(patients.toSorted((a, b) => a.code.localeCompare(b.code)));
  });
  it("holds many patients (the data is split across cells)", () => {
    const many = Array.from({ length: 2000 }, (_, i) => ({ ...p(1, i), patientId: crypto.randomUUID(), code: `C${i}` }));
    const parsed = parseBackupFile(backupWorkbook(makeBackup(USER, many, new Date()), "x"), USER);
    expect(parsed.ok && parsed.backup.patients).toHaveLength(2000);
  });
  it("refuses a file whose visible list was edited", () => {
    const edited = tamper(file(), "xl/worksheets/sheet1.xml", (x) => x.replace("דנה כהן", "Someone else"));
    expect(parseBackupFile(edited, USER)).toMatchObject({ ok: false, error: expect.stringMatching(/changed/) });
  });
  it("refuses a file whose hidden data was edited", () => {
    const edited = tamper(file(), "xl/worksheets/sheet2.xml", (x) => x.replace("0501234567", "0509999999"));
    expect(parseBackupFile(edited, USER)).toMatchObject({ ok: false, error: expect.stringMatching(/changed/) });
  });
  it("refuses a file with an added row", () => {
    const edited = tamper(file(), "xl/worksheets/sheet1.xml", (x) =>
      x.replace("</sheetData>", '<row r="9"><c r="A9" t="inlineStr"><is><t>P-9</t></is></c></row></sheetData>'),
    );
    expect(parseBackupFile(edited, USER).ok).toBe(false);
  });
  it("refuses another account's file", () => {
    const other = backupWorkbook(makeBackup(OTHER, patients, new Date()), "x");
    expect(parseBackupFile(other, USER)).toMatchObject({ ok: false, error: expect.stringMatching(/different account/) });
  });
  it("still loads an older JSON backup", () => {
    const json = strToU8(JSON.stringify(makeBackup(USER, patients, new Date())));
    expect(parseBackupFile(json, USER).ok).toBe(true);
  });
});
