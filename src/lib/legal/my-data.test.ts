import { describe, expect, it } from "vitest";
import { appConfig } from "@/config/app.config";
import { myDataFileName, withLocalNames } from "./my-data";

describe("withLocalNames", () => {
  const server = {
    account: { firstName: "Meredith" },
    patients: [{ code: "P-AAAA" }, { code: "P-BBBB" }],
    appointments: [{ patientCode: "P-AAAA" }, { patientCode: "P-ZZZZ" }, { patientCode: null }],
    bookingLinks: [{ patientCode: "P-BBBB" }],
    bookingRequests: [],
  };
  const local = [
    { code: "P-AAAA", name: "Lexie Grey", phone: "050-0000000" },
    { code: "P-BBBB", name: "Owen Hunt", phone: "052-1111111" },
  ];
  it("adds names and phones from this device, by code", () => {
    const out = withLocalNames(server, local, new Date("2026-12-22T10:00:00Z")) as Record<string, Record<string, unknown>[]>;
    expect(out.patients[0]).toMatchObject({ code: "P-AAAA", name: "Lexie Grey", phone: "050-0000000" });
    expect(out.appointments[0]).toMatchObject({ patientName: "Lexie Grey" });
    expect(out.appointments[1]).not.toHaveProperty("patientName");
    expect(out.bookingLinks[0]).toMatchObject({ patientName: "Owen Hunt" });
    expect(out.account).toEqual({ firstName: "Meredith" });
    expect((out.about as unknown as { exportedAt: string }).exportedAt).toBe("2026-12-22T10:00:00.000Z");
  });
  it("while names are off, the note doesn't speak of names", () => {
    const note = (namesOn: boolean) => (withLocalNames(server, [], new Date(), namesOn).about as { note: string }).note;
    expect(note(true)).toContain("names");
    expect(note(false)).not.toContain("names");
  });
  it("without names on this device, codes only", () => {
    const out = withLocalNames(server, [], new Date()) as Record<string, Record<string, unknown>[]>;
    expect(out.patients[0]).toEqual({ code: "P-AAAA" });
  });
});

describe("myDataFileName", () => {
  it("is the prefix and the local date", () => {
    // 23:30 UTC on the 21st is already the 22nd in Israel.
    expect(myDataFileName(appConfig.legal.exportFilePrefix, new Date("2026-12-21T23:30:00Z"), "Asia/Jerusalem")).toBe(
      `${appConfig.legal.exportFilePrefix} 2026-12-22.json`,
    );
  });
});
