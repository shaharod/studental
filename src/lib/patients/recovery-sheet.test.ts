import { describe, expect, it } from "vitest";
import { appConfig } from "@/config/app.config";
import { buildRecoverySheet, recoverySheetFileName, wrapText, type RecoverySheetInput } from "./recovery-sheet";
import { newRecoveryKey } from "./sync-crypto";

const { timeZone } = appConfig.calendar;
const input: RecoverySheetInput = {
  appName: appConfig.pwa.name,
  email: "student@test.local",
  recoveryKey: newRecoveryKey(appConfig.patients.sync),
  appUrl: "https://app.test",
  now: new Date("2026-12-13T10:00:00Z"),
  timeZone,
};
const text = (bytes: Uint8Array) => String.fromCharCode(...bytes);

describe("recovery sheet PDF", () => {
  it("is a one-page PDF with the key, the email and the app's address", () => {
    const pdf = text(buildRecoverySheet(input));
    expect(pdf.startsWith("%PDF-1.4\n")).toBe(true);
    expect(pdf.trimEnd().endsWith("%%EOF")).toBe(true);
    expect(pdf).toContain("/Count 1");
    expect(pdf).toContain(`(${input.recoveryKey})`);
    expect(pdf).toContain(input.email);
    expect(pdf).toContain(input.appUrl);
    expect(pdf).toContain("Made on 13 Dec 2026");
  });

  it("points to every object at its exact place (so readers open it)", () => {
    const pdf = text(buildRecoverySheet(input));
    const xrefAt = Number(pdf.match(/startxref\n(\d+)/)![1]);
    expect(pdf.slice(xrefAt, xrefAt + 4)).toBe("xref");
    const offsets = [...pdf.slice(xrefAt).matchAll(/^(\d{10}) 00000 n $/gm)].map((m) => Number(m[1]));
    expect(offsets.length).toBeGreaterThan(0);
    offsets.forEach((at, i) => expect(pdf.slice(at).startsWith(`${i + 1} 0 obj`)).toBe(true));
    const length = Number(pdf.match(/\/Length (\d+) >>\nstream\n/)![1]);
    const start = pdf.indexOf("stream\n") + "stream\n".length;
    expect(pdf.slice(start + length, start + length + "\nendstream".length)).toBe("\nendstream");
  });

  it("escapes brackets and replaces letters the PDF fonts don't have", () => {
    const pdf = text(buildRecoverySheet({ ...input, email: "a(b)\\c@test.local", appUrl: "https://שלום.test" }));
    expect(pdf).toContain("a\\(b\\)\\\\c@test.local");
    expect(pdf).toContain("https://????.test");
    expect([...buildRecoverySheet(input)].every((b) => b <= 0xff)).toBe(true);
  });

  it("wraps long text into lines that fit", () => {
    const lines = wrapText("word ".repeat(100), "regular", 11);
    expect(lines.length).toBeGreaterThan(1);
    expect(lines.join(" ")).toBe("word ".repeat(100).trim());
    const longest = Math.max(...lines.map((l) => l.length));
    expect(lines.every((l) => l.length <= longest)).toBe(true);
  });

  it("names the file with the prefix and the date", () => {
    const prefix = appConfig.patients.recoverySheetFilePrefix;
    expect(recoverySheetFileName(prefix, input.now, timeZone)).toBe(`${prefix} 2026-12-13.pdf`);
  });
});
