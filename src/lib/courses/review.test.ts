import { describe, expect, it } from "vitest";
import { courseReview, plannedThisWeek, reviewCounts, sameProcedure } from "./review";
import type { Course, CoursesData, Requirement, ReviewItem } from "./types";

const course = (id: string, archived = false): Course => ({ id, name: id, archived, createdAt: "2026-12-13T00:00:00Z" });
const req = (id: string, courseId: string, procedure: string, countsAs: Requirement["countsAs"] = "either"): Requirement => ({
  id,
  courseId,
  procedure,
  requiredCount: 3,
  countsAs,
});
const item = (id: string, title: string | null, myRole: ReviewItem["myRole"] = "main"): ReviewItem => ({
  appointmentId: id,
  start: "2026-12-01T08:00:00Z",
  end: "2026-12-01T09:00:00Z",
  title,
  myRole,
  patientId: null,
  patientCode: null,
  courseId: null,
});
const data = (over: Partial<CoursesData>): CoursesData => ({
  courses: [],
  requirements: [],
  logs: [],
  toReview: [],
  planned: [],
  ...over,
});

describe("sameProcedure", () => {
  it("ignores case and extra spaces", () => {
    expect(sameProcedure("  composite   FILLING ", "Composite filling")).toBe(true);
    expect(sameProcedure("Composite", "Composite filling")).toBe(false);
    expect(sameProcedure(null, "Composite filling")).toBe(false);
  });
});

describe("courseReview", () => {
  const d = data({
    courses: [course("A"), course("B"), course("Old", true)],
    requirements: [
      req("fill", "A", "Filling", "main"),
      req("assist", "A", "Filling", "assistant"),
      req("ext", "B", "Extraction"),
      req("old", "Old", "Crown"),
    ],
    toReview: [
      item("1", "filling"), // A: fill
      item("2", "Filling", "assistant"), // A: assist (never under the main-only one)
      item("3", "Extraction"), // B only
      item("4", "Crown"), // matches only an ARCHIVED course -> other
      item("5", null), // no procedure -> other
    ],
  });

  it("puts each appointment under the requirement it matches, by procedure and role", () => {
    const r = courseReview(d.courses[0], d);
    expect(r.byRequirement.get("fill")?.map((i) => i.appointmentId)).toEqual(["1"]);
    expect(r.byRequirement.get("assist")?.map((i) => i.appointmentId)).toEqual(["2"]);
  });

  it("other = matches no ACTIVE course; shown under every active course", () => {
    expect(courseReview(d.courses[0], d).other.map((i) => i.appointmentId)).toEqual(["4", "5"]);
    expect(courseReview(d.courses[1], d).other.map((i) => i.appointmentId)).toEqual(["4", "5"]);
  });

  it("counts different appointments once", () => {
    expect(courseReview(d.courses[0], d).count).toBe(4); // 1, 2, 4, 5
    expect(courseReview(d.courses[1], d).count).toBe(3); // 3, 4, 5
  });

  it("archived courses count 0 for the My Courses / Home hint", () => {
    expect(Object.fromEntries(reviewCounts(d))).toEqual({ A: 4, B: 3, Old: 0 });
  });

  it("an appointment linked to a course shows only there", () => {
    const linked = data({
      ...d,
      toReview: [
        { ...item("x", "Extraction"), courseId: "A" }, // matches B's requirement, but linked to A -> A's other
        { ...item("y", "Filling"), courseId: "B" }, // matches A's, but linked to B -> B's other
        { ...item("z", "Crown"), courseId: "Old" }, // linked to an archived course -> as if not linked
      ],
    });
    const a = courseReview(linked.courses[0], linked);
    const b = courseReview(linked.courses[1], linked);
    expect(a.other.map((i) => i.appointmentId)).toEqual(["x", "z"]);
    expect(a.byRequirement.get("fill")).toEqual([]);
    expect(b.other.map((i) => i.appointmentId)).toEqual(["y", "z"]);
    expect(b.byRequirement.get("ext")).toEqual([]);
  });

  it("this week's plan: linked here or matching a requirement; not unmatched ones", () => {
    const week = data({
      ...d,
      planned: [
        item("p1", "Filling"), // A
        { ...item("p2", "Anything"), courseId: "A" }, // linked to A
        item("p3", "Unknown"), // matches nothing: not shown
        { ...item("p4", "Filling"), courseId: "B" }, // linked to B
      ],
    });
    expect(plannedThisWeek(week.courses[0], week).map((i) => i.appointmentId)).toEqual(["p1", "p2"]);
    expect(plannedThisWeek(week.courses[1], week).map((i) => i.appointmentId)).toEqual(["p4"]);
  });
});
