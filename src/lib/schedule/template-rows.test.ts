import { describe, expect, it } from "vitest";
import { appConfig } from "@/config/app.config";
import { getMessages } from "@/lib/i18n/messages";

const REQUIRED_MISSING = getMessages("en", null).common.requiredMissing;
import {
  applyResultText,
  checkApplyRange,
  checkTemplate,
  daysIncluded,
  rowsSummary,
  sortRows,
  weekdayName,
  weekdaysFrom,
} from "./template-rows";
import type { TemplateRow } from "./types";

const limits = appConfig.schedule;
const locale = "en-gb";
const row = (weekday: number, from: string, to: string): TemplateRow => ({ weekday, from, to, visibleTo: null });

describe("weekdays", () => {
  it("names Sunday as day 0", () => {
    expect(weekdayName(0, locale)).toBe("Sun");
    expect(weekdayName(6, locale, "long")).toBe("Saturday");
  });
  it("lists the week from its first day", () => {
    expect(weekdaysFrom(0)).toEqual([0, 1, 2, 3, 4, 5, 6]);
    expect(weekdaysFrom(1)).toEqual([1, 2, 3, 4, 5, 6, 0]);
  });
});

describe("sortRows", () => {
  it("sorts by weekday, then time", () => {
    const rows = [row(4, "10:00", "13:00"), row(1, "14:00", "16:00"), row(1, "09:00", "10:00"), row(0, "10:00", "13:00")];
    expect(sortRows(rows).map((r) => `${r.weekday} ${r.from}`)).toEqual(["0 10:00", "1 09:00", "1 14:00", "4 10:00"]);
  });
  it("follows the week's first day", () => {
    expect(sortRows([row(0, "10:00", "11:00"), row(1, "10:00", "11:00")], 1).map((r) => r.weekday)).toEqual([1, 0]);
  });
});

describe("checkTemplate", () => {
  it("accepts a good template, touching rows included", () => {
    expect(checkTemplate("Semester A", [row(0, "10:00", "13:00"), row(0, "13:00", "15:00"), row(1, "10:00", "13:00")], limits, locale)).toBeNull();
  });
  it("asks for the name and empty times", () => {
    expect(checkTemplate("  ", [row(0, "10:00", "13:00")], limits, locale)).toBe(REQUIRED_MISSING);
    expect(checkTemplate("A", [row(0, "", "13:00")], limits, locale)).toBe(REQUIRED_MISSING);
  });
  it("refuses To not after From", () => {
    expect(checkTemplate("A", [row(0, "13:00", "13:00")], limits, locale)).toMatch(/after its From/);
  });
  it("refuses overlapping rows on the same weekday", () => {
    expect(checkTemplate("A", [row(2, "10:00", "13:00"), row(2, "12:00", "14:00")], limits, locale)).toBe("Two rows overlap on Tuesday.");
  });
  it("needs a row, and keeps to the limits", () => {
    expect(checkTemplate("A", [], limits, locale)).toMatch(/at least one row/);
    expect(checkTemplate("x".repeat(limits.templateNameMaxLength + 1), [row(0, "10:00", "11:00")], limits, locale)).toMatch(/at most/);
    const many = Array.from({ length: limits.maxTemplateRows + 1 }, () => row(0, "10:00", "11:00"));
    expect(checkTemplate("A", many, limits, locale)).toMatch(/at most/);
  });
});

describe("rowsSummary", () => {
  it("groups the times of one weekday", () => {
    expect(rowsSummary([row(4, "10:00", "13:00"), row(1, "14:00", "16:00"), row(1, "10:00", "13:00")], locale)).toBe(
      "Mon 10:00–13:00, 14:00–16:00 · Thu 10:00–13:00",
    );
  });
});

describe("apply", () => {
  it("counts days with both ends", () => {
    expect(daysIncluded("2027-03-01", "2027-03-07")).toBe(7);
    expect(daysIncluded("2027-03-01", "2027-03-01")).toBe(1);
    expect(daysIncluded("2027-02-27", "2027-03-02")).toBe(4);
  });
  it("checks the dates", () => {
    expect(checkApplyRange("2027-03-01", "", limits.maxApplyDays)).toBe(REQUIRED_MISSING);
    expect(checkApplyRange("2027-03-02", "2027-03-01", limits.maxApplyDays)).toMatch(/on or after/);
    expect(checkApplyRange("2027-03-01", "2027-03-01", limits.maxApplyDays)).toBeNull();
    expect(checkApplyRange("2027-01-01", "2027-12-31", limits.maxApplyDays)).toMatch(/at a time/);
  });
  it("says what was done", () => {
    expect(applyResultText({ added: 7, skipped: 1 })).toBe("7 slots added. 1 skipped (past, booked or already open).");
    expect(applyResultText({ added: 1, skipped: 0 })).toBe("1 slot added.");
    expect(applyResultText({ added: 0, skipped: 3 })).toBe("No slots added. 3 skipped (past, booked or already open).");
  });
  it("writes the result in Hebrew when given Hebrew texts", () => {
    const he = getMessages("he", null);
    expect(applyResultText({ added: 1, skipped: 0 }, he)).toBe("נוסף חלון אחד.");
    expect(applyResultText({ added: 7, skipped: 1 }, he)).toBe("נוספו 7 חלונות. 1 דולגו (עברו, תפוסים או כבר פתוחים).");
    expect(checkApplyRange("", "", 10, he)).toBe(he.common.requiredMissing);
  });
});
