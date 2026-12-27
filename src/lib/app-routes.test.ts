import { describe, expect, it } from "vitest";
import {
  APP_ROUTES,
  BACK_FROM,
  CALENDAR_FOCUS,
  SETTINGS_FROM,
  accountScreenRoute,
  accountSettingsRoute,
  calendarFocusFromCourse,
  calendarFocusRoute,
  courseRoute,
  patientRoute,
  settingsBackPath,
  settingsFrom,
} from "./app-routes";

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

describe("Account Settings back link", () => {
  it("remembers the page it was opened from, with its query", () => {
    const from = `${APP_ROUTES.calendar}?a=1`;
    const url = new URL(accountSettingsRoute(from), "http://x");
    expect(url.pathname).toBe(APP_ROUTES.account);
    expect(url.searchParams.get(SETTINGS_FROM)).toBe(from);
    expect(settingsBackPath(url.searchParams.get(SETTINGS_FROM) ?? undefined)).toBe(from);
  });

  it("goes Home when there is no page, another site, or Account Settings itself", () => {
    expect(accountSettingsRoute()).toBe(APP_ROUTES.account);
    for (const bad of [undefined, "", "https://evil.test", "//evil.test", "/\\evil.test", APP_ROUTES.account, `${APP_ROUTES.account}?from=/`, APP_ROUTES.accountPartners, ["/a", "/b"]]) {
      expect(settingsBackPath(bad)).toBe(APP_ROUTES.home);
      expect(settingsFrom(bad)).toBeUndefined();
    }
  });

  it("its own screens pass the page on, so Account Settings' Back still goes there", () => {
    const from = APP_ROUTES.patients;
    const url = new URL(accountScreenRoute(APP_ROUTES.accountPartners, from), "http://x");
    expect(url.pathname).toBe(APP_ROUTES.accountPartners);
    expect(settingsFrom(url.searchParams.get(SETTINGS_FROM) ?? undefined)).toBe(from);
    expect(accountScreenRoute(APP_ROUTES.accountDevice)).toBe(APP_ROUTES.accountDevice);
  });
});
