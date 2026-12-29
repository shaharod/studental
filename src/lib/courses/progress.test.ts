import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { appConfig } from "@/config/app.config";
import { courseProgress, progressSegments, requirementColor, requirementProgress } from "./progress";
import type { Course, LogEntry, Requirement } from "./types";

const FULL = appConfig.courses.doneAtPercent;
const course: Course = { id: "c1", name: "Operative", archived: false, createdAt: "2026-12-13T00:00:00Z" };
const other: Course = { ...course, id: "c2", name: "Other" };
const req = (id: string, requiredCount: number, courseId = "c1"): Requirement => ({
  id,
  courseId,
  procedure: `P ${id}`,
  requiredCount,
  countsAs: "either",
});
const logs = (requirementId: string, n: number): LogEntry[] =>
  Array.from({ length: n }, (_, i) => ({ id: `${requirementId}-${i}`, requirementId, performedOn: "2026-12-01", role: "main", fromAppointment: false, appointment: null }));

describe("requirementProgress", () => {
  it("counts only this requirement's logs", () => {
    const p = requirementProgress(req("r1", 4), [...logs("r1", 1), ...logs("r2", 3)], FULL);
    expect(p).toMatchObject({ done: 1, left: 3, percent: 25, complete: false });
  });

  it("caps at 100% and never shows a negative left", () => {
    const p = requirementProgress(req("r1", 2), logs("r1", 5), FULL);
    expect(p).toMatchObject({ done: 5, left: 0, percent: 100, complete: true });
  });

  it("rounds down, so 99.9% isn't shown as done", () => {
    expect(requirementProgress(req("r1", 3), logs("r1", 2), FULL).percent).toBe(66);
  });
});

describe("courseProgress", () => {
  it("adds up its own requirements; extras don't fill another requirement", () => {
    const requirements = [req("r1", 2), req("r2", 3), req("x", 9, "c2")];
    const p = courseProgress(course, requirements, [...logs("r1", 5), ...logs("r2", 1), ...logs("x", 9)], FULL);
    expect(p.requirements).toHaveLength(2);
    expect(p).toMatchObject({ required: 5, done: 3, left: 2, percent: 60, complete: false });
  });

  it("is complete only when every requirement is", () => {
    const requirements = [req("r1", 1), req("r2", 1)];
    expect(courseProgress(course, requirements, [...logs("r1", 1), ...logs("r2", 1)], FULL).complete).toBe(true);
    expect(courseProgress(course, requirements, logs("r1", 1), FULL).complete).toBe(false);
  });

  it("a course with no requirements is 0% and not complete", () => {
    expect(courseProgress(other, [], [], FULL)).toMatchObject({ required: 0, percent: 0, complete: false });
  });
});

describe("progressSegments", () => {
  const COLORS = appConfig.courses.requirementColors;

  it("one part per requirement with something done, in order, extras not counted", () => {
    const reqs = [req("r1", 4), req("r2", 2), req("r3", 3)];
    const p = courseProgress(course, reqs, [...logs("r1", 1), ...logs("r3", 9)], FULL);
    expect(progressSegments(p, COLORS)).toEqual([
      { key: "r1", value: 1, color: requirementColor(0, COLORS) },
      { key: "r3", value: 3, color: requirementColor(2, COLORS) },
    ]);
    // The parts add up to the course's "done".
    expect(progressSegments(p, COLORS).reduce((s, x) => s + x.value, 0)).toBe(p.done);
  });

  it("colors repeat after the last one", () => {
    expect(requirementColor(COLORS, COLORS)).toBe(requirementColor(0, COLORS));
    expect(requirementColor(1, COLORS)).not.toBe(requirementColor(0, COLORS));
  });
});

describe("requirement colors in the theme", () => {
  it("globals.css sets exactly courses.requirementColors colors, for light and for dark", () => {
    const css = readFileSync("src/app/globals.css", "utf8");
    const n = appConfig.courses.requirementColors;
    for (let i = 1; i <= n; i++) expect(css.match(new RegExp(`--sd-req-${i}:`, "g"))).toHaveLength(2);
    expect(css).not.toMatch(new RegExp(`--sd-req-${n + 1}:`));
  });
});
