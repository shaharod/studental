import { describe, expect, it } from "vitest";
import { APP_ROUTES, BACK_FROM, CALENDAR_FOCUS, calendarFocusFromCourse, calendarFocusRoute, courseRoute, patientRoute } from "./app-routes";

describe("app routes", () => {
  it("a patient's page sits under My Patients", () => {
    expect(patientRoute("P-AB12")).toBe(`${APP_ROUTES.patients}/P-AB12`);
  });
  it("the calendar link carries the appointment, its time and the patient", () => {
    const url = new URL(calendarFocusRoute("id-1", "2030-01-06T09:00:00+02:00", "P-AB12"), "http://x");
    expect(url.pathname).toBe(APP_ROUTES.calendar);
    expect(url.searchParams.get(CALENDAR_FOCUS.appointment)).toBe("id-1");
    expect(url.searchParams.get(CALENDAR_FOCUS.at)).toBe("2030-01-06T09:00:00+02:00");
    expect(url.searchParams.get(CALENDAR_FOCUS.patient)).toBe("P-AB12");
  });
  it("a patient opened from Home says so in its address", () => {
    const url = new URL(patientRoute("P-AB12", BACK_FROM.home), "http://x");
    expect(url.pathname).toBe(`${APP_ROUTES.patients}/P-AB12`);
    expect(url.searchParams.get(BACK_FROM.param)).toBe(BACK_FROM.home);
  });
  it("a course opened from Home says so in its address", () => {
    expect(courseRoute("c1")).toBe(`${APP_ROUTES.courses}/c1`);
    const url = new URL(courseRoute("c1", BACK_FROM.home), "http://x");
    expect(url.pathname).toBe(`${APP_ROUTES.courses}/c1`);
    expect(url.searchParams.get(BACK_FROM.param)).toBe(BACK_FROM.home);
  });
  it("from a course, the calendar link carries the course instead of a patient", () => {
    const url = new URL(calendarFocusFromCourse("id-1", "2030-01-06T09:00:00+02:00", "course-1"), "http://x");
    expect(url.pathname).toBe(APP_ROUTES.calendar);
    expect(url.searchParams.get(CALENDAR_FOCUS.course)).toBe("course-1");
    expect(url.searchParams.get(CALENDAR_FOCUS.patient)).toBeNull();
  });
});
