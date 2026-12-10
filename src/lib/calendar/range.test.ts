import { describe, expect, it } from "vitest";
import { parseTstzRange } from "./range";

describe("parseTstzRange", () => {
  it("reads Postgres range text", () => {
    expect(parseTstzRange('["2030-01-06 07:00:00+00","2030-01-06 09:30:00+00")')).toEqual({
      start: "2030-01-06T07:00:00.000Z",
      end: "2030-01-06T09:30:00.000Z",
    });
  });
  it("handles other offsets", () => {
    expect(parseTstzRange('["2030-01-06 09:00:00+02","2030-01-06 10:00:00+02")')?.start).toBe("2030-01-06T07:00:00.000Z");
  });
  it("rejects garbage", () => {
    expect(parseTstzRange("nonsense")).toBeNull();
  });
});
