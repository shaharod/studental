import { describe, expect, it } from "vitest";
import { appConfig } from "@/config/app.config";
import { cutWindows, toZonedIso } from "./windows";

const { timeZone } = appConfig.calendar;
const at = (date: string, time: string) => `${date}T${time}:00+02:00`; // winter time in Israel
const ms = (iso: string) => Date.parse(iso);
const D = "2030-01-06";
const LONG_AGO = at("2000-01-01", "00:00");
const hours = (n: number) => n * 60;

/** Start times as local "HH:MM" for easy reading. */
const starts = (w: { start: string }[]) => w.map((x) => x.start.slice(11, 16));

describe("cutWindows", () => {
  it("cuts a slot into back-to-back windows from its start (8–14 with 3:00 = 8–11, 11–14)", () => {
    const w = cutWindows({ open: [{ start: at(D, "08:00"), end: at(D, "14:00") }], busy: [], durationMin: hours(3), earliest: LONG_AGO, timeZone });
    expect(starts(w)).toEqual(["08:00", "11:00"]);
    expect(ms(w[1].end)).toBe(ms(at(D, "14:00")));
  });

  it("drops a leftover shorter than the length (8–13 with 3:00 = only 8–11)", () => {
    const w = cutWindows({ open: [{ start: at(D, "08:00"), end: at(D, "13:00") }], busy: [], durationMin: hours(3), earliest: LONG_AGO, timeZone });
    expect(starts(w)).toEqual(["08:00"]);
  });

  it("leaves out appointments and starts again after them", () => {
    const w = cutWindows({
      open: [{ start: at(D, "08:00"), end: at(D, "16:00") }],
      busy: [{ start: at(D, "09:00"), end: at(D, "10:00") }],
      durationMin: hours(3),
      earliest: LONG_AGO,
      timeZone,
    });
    expect(starts(w)).toEqual(["10:00", "13:00"]);
  });

  it("joins touching open slots before cutting", () => {
    const w = cutWindows({
      open: [
        { start: at(D, "11:00"), end: at(D, "14:00") },
        { start: at(D, "08:00"), end: at(D, "11:00") },
      ],
      busy: [],
      durationMin: hours(2),
      earliest: LONG_AGO,
      timeZone,
    });
    expect(starts(w)).toEqual(["08:00", "10:00", "12:00"]);
  });

  it("drops windows that start too soon, without moving the others", () => {
    const w = cutWindows({ open: [{ start: at(D, "08:00"), end: at(D, "14:00") }], busy: [], durationMin: hours(2), earliest: at(D, "09:00"), timeZone });
    expect(starts(w)).toEqual(["10:00", "12:00"]);
  });

  it("returns times with the calendar's offset, soonest first, across days", () => {
    const w = cutWindows({
      open: [
        { start: at("2030-01-07", "08:00"), end: at("2030-01-07", "10:00") },
        { start: at(D, "08:00"), end: at(D, "10:00") },
      ],
      busy: [],
      durationMin: hours(2),
      earliest: LONG_AGO,
      timeZone,
    });
    expect(w.map((x) => x.start.slice(0, 10))).toEqual([D, "2030-01-07"]);
    expect(w[0].start.endsWith("+02:00")).toBe(true);
  });

  it("gives nothing for a length of zero", () => {
    expect(cutWindows({ open: [{ start: at(D, "08:00"), end: at(D, "14:00") }], busy: [], durationMin: 0, earliest: LONG_AGO, timeZone })).toEqual([]);
  });
});

describe("toZonedIso", () => {
  it("uses summer time in summer", () => {
    expect(toZonedIso(Date.parse("2030-07-01T06:00:00Z"), timeZone)).toMatch(/T09:00:00\.000\+03:00$/);
  });
});
