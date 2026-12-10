import { describe, expect, it } from "vitest";
import { freeSegments, outside, overlapsAny, pickFreeBlock, subtractBusy, freeTimeChange } from "./free-time";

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

describe("overlapsAny", () => {
  const blocks = [{ start: 10, end: 20 }];
  it("is true when the span touches a block", () => {
    expect(overlapsAny(blocks, { start: 15, end: 25 })).toBe(true);
  });
  it("is false for a span right after a block", () => {
    expect(overlapsAny(blocks, { start: 20, end: 30 })).toBe(false);
  });
});

describe("pickFreeBlock", () => {
  const blocks = [{ start: 30, end: 40 }, { start: 10, end: 20 }];
  it("picks the first block that hasn't ended yet", () => {
    expect(pickFreeBlock(blocks, 25)).toEqual({ start: 30, end: 40 });
  });
  it("falls back to the first block when all are past", () => {
    expect(pickFreeBlock(blocks, 50)).toEqual({ start: 10, end: 20 });
  });
  it("is null with no free time", () => {
    expect(pickFreeBlock([], 0)).toBeNull();
  });
});

describe("outside (what to remove when a free block is changed)", () => {
  const at = (h: number) => new Date(Date.UTC(2026, 0, 1, h)).toISOString();
  const old = { start: at(9), end: at(12) };
  it("shrinking keeps the middle: removes both ends", () => {
    expect(outside(old, { start: at(10), end: at(11) })).toEqual([
      { start: at(9), end: at(10) },
      { start: at(11), end: at(12) },
    ]);
  });
  it("growing removes nothing", () => {
    expect(outside(old, { start: at(8), end: at(13) })).toEqual([]);
  });
  it("moving away removes all of the old block", () => {
    expect(outside(old, { start: at(14), end: at(15) })).toEqual([old]);
  });
});

describe("freeTimeChange", () => {
  const blocks = [{ start: 10, end: 20 }, { start: 20, end: 30 }, { start: 50, end: 60 }];
  it("says when the time is already free (even across touching blocks)", () => {
    expect(freeTimeChange(blocks, { start: 12, end: 18 })).toBe("inside");
    expect(freeTimeChange(blocks, { start: 15, end: 25 })).toBe("inside");
    expect(freeTimeChange(blocks, { start: 50, end: 60 })).toBe("inside");
  });
  it("says when it extends a block (overlapping or touching)", () => {
    expect(freeTimeChange(blocks, { start: 25, end: 40 })).toBe("extends");
    expect(freeTimeChange(blocks, { start: 40, end: 50 })).toBe("extends");
  });
  it("says when it's separate", () => {
    expect(freeTimeChange(blocks, { start: 35, end: 45 })).toBe("new");
    expect(freeTimeChange([], { start: 35, end: 45 })).toBe("new");
  });
});
