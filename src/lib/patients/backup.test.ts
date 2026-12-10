import { describe, expect, it } from "vitest";
import { appConfig } from "@/config/app.config";
import { backupFileName, makeBackup, mergePatients, parseBackup, type LocalPatient } from "./backup";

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
  it("names the file with the configured prefix", () => {
    expect(backupFileName(appConfig.patients.backupFilePrefix, new Date())).toMatch(
      new RegExp(`^${appConfig.patients.backupFilePrefix}-\\d{4}-\\d{2}-\\d{2}\\.json$`),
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
