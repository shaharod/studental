import { describe, expect, it } from "vitest";
import { en, he } from "./bookingPublic";

describe("aboutLength", () => {
  it("writes lengths in English words", () => {
    expect(en.aboutLength(45)).toBe("About 45 minutes");
    expect(en.aboutLength(60)).toBe("About 1 hour");
    expect(en.aboutLength(180)).toBe("About 3 hours");
    expect(en.aboutLength(90)).toBe("About 1½ hours");
    expect(en.aboutLength(150)).toBe("About 2½ hours");
    expect(en.aboutLength(75)).toBe("About 1 hour 15 minutes");
    expect(en.aboutLength(135)).toBe("About 2 hours 15 minutes");
  });
  it("writes lengths in Hebrew words", () => {
    expect(he.aboutLength(45)).toBe("כ-45 דקות");
    expect(he.aboutLength(60)).toBe("כשעה");
    expect(he.aboutLength(120)).toBe("כשעתיים");
    expect(he.aboutLength(180)).toBe("כ-3 שעות");
    expect(he.aboutLength(90)).toBe("כשעה וחצי");
    expect(he.aboutLength(135)).toBe("כשעתיים ו-15 דקות");
  });
});
