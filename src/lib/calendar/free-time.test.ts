import { describe, expect, it } from "vitest";
import { freeSegments, subtractBusy } from "./free-time";

// Plain numbers stand for times; only their order matters here.
describe("subtractBusy", () => {
  it("cuts busy time out of free time", () => {
    expect(subtractBusy([{ start: 0, end: 10 }], [{ start: 3, end: 5 }])).toEqual([
      { start: 0, end: 3 },
      { start: 5, end: 10 },
    ]);
  });
  it("removes free time that is fully busy", () => {
    expect(subtractBusy([{ start: 2, end: 4 }], [{ start: 0, end: 10 }])).toEqual([]);
  });
  it("joins touching free blocks", () => {
    expect(subtractBusy([{ start: 0, end: 5 }, { start: 5, end: 8 }], [])).toEqual([{ start: 0, end: 8 }]);
  });
});

describe("freeSegments", () => {
  it("without a partner, all my free time is 'mine'", () => {
    expect(freeSegments({ free: [{ start: 0, end: 10 }], busy: [] }, null)).toEqual([{ start: 0, end: 10, kind: "mine" }]);
  });

  it("labels mine / both / partner pieces", () => {
    const out = freeSegments({ free: [{ start: 0, end: 10 }], busy: [] }, { free: [{ start: 5, end: 15 }], busy: [] });
    expect(out).toEqual([
      { start: 0, end: 5, kind: "mine" },
      { start: 5, end: 10, kind: "both" },
      { start: 10, end: 15, kind: "partner" },
    ]);
  });

  it("an appointment of either person removes 'both free'", () => {
    const out = freeSegments(
      { free: [{ start: 0, end: 10 }], busy: [] },
      { free: [{ start: 0, end: 10 }], busy: [{ start: 4, end: 6 }] },
    );
    expect(out).toEqual([
      { start: 0, end: 4, kind: "both" },
      { start: 4, end: 6, kind: "mine" },
      { start: 6, end: 10, kind: "both" },
    ]);
  });
});
