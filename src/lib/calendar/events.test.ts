import { describe, expect, it } from "vitest";
import { buildEvents, initials, NO_TITLE, partnerFreeOf, partsInside } from "./events";
import type { CalendarData } from "./types";

const ME = "11111111-1111-4111-8111-111111111111";
const PARTNER = "22222222-2222-4222-8222-222222222222";
const PATIENT = "33333333-3333-4333-8333-333333333333";
const t = (h: number) => new Date(Date.UTC(2030, 0, 6, h)).toISOString();

const data: CalendarData = {
  me: { id: ME, name: "Me" },
  partners: [{ id: PARTNER, name: "Partner" }],
  partner: { id: PARTNER, name: "Partner" },
  availability: [
    { userId: ME, start: t(6), end: t(10) },
    { userId: PARTNER, start: t(8), end: t(12) },
  ],
  appointments: [
    {
      id: "a1", kind: "patient", ownerUserId: ME, patientId: PATIENT, patientCode: "P-AAAA", title: "Root canal",
      start: t(8), end: t(9), participants: [{ userId: ME, role: "main" }, { userId: PARTNER, role: "assistant" }],
    },
    {
      id: "a2", kind: "personal", ownerUserId: PARTNER, patientId: null, patientCode: null, title: null,
      start: t(11), end: t(12), participants: [{ userId: PARTNER, role: "main" }],
    },
  ],
};

describe("buildEvents", () => {
  it("shows the procedure and who's in it, never the patient", () => {
    const block = buildEvents(data).find((e) => e.id === "a1");
    expect(block?.title).toBe("Root canal");
    expect(block?.extendedProps?.subtitle).toBe("M + P");
    expect(JSON.stringify(block)).not.toContain("P-AAAA");
  });

  it("lets only the owner drag an appointment", () => {
    expect(buildEvents(data).find((e) => e.id === "a1")?.editable).toBe(true);
    const partnersPatient = { ...data, appointments: [{ ...data.appointments[0], ownerUserId: PARTNER }] };
    expect(buildEvents(partnersPatient).find((e) => e.id === "a1")?.editable).toBe(false);
  });

  it("gives old appointments without a title a plain label", () => {
    const old = { ...data, appointments: [{ ...data.appointments[0], title: null }] };
    expect(buildEvents(old).find((e) => e.id === "a1")?.title).toBe(NO_TITLE);
  });

  it("hides the partner's personal event too", () => {
    expect(buildEvents(data).find((x) => x.id === "a2")).toBeUndefined();
  });

  it("hides my partner's own appointment (I'm not in it) completely; that time isn't their free time", () => {
    const theirs = {
      ...data,
      appointments: [{ ...data.appointments[0], ownerUserId: PARTNER, participants: [{ userId: PARTNER, role: "main" as const }] }],
    };
    const events = buildEvents(theirs);
    expect(events.find((x) => x.id === "a1")).toBeUndefined();
    // Me free 6–10, partner free 8–12 but busy 8–9: both free only 9–10.
    const green = events.filter((e) => e.classNames.includes("sd-bookable"));
    expect(green.map((e) => [e.start, e.end])).toEqual([[t(9), t(10)]]);
  });

  it("everyday screen: green where both are really free, pale grey where only I am", () => {
    const bg = buildEvents(data).filter((e) => e.display === "background");
    // Me free 6–10 but busy 8–9; partner free from 8: only me 6–8, both 9–10.
    expect(bg).toEqual([
      { start: t(6), end: t(8), display: "background", classNames: ["sd-only-me"] },
      { start: t(9), end: t(10), display: "background", classNames: ["sd-bookable"] },
    ]);
  });

  it("can hide either color on the everyday screen, but never on the free-time screen", () => {
    const count = (events: ReturnType<typeof buildEvents>, c: string) => events.filter((e) => e.classNames.includes(c)).length;
    const noGrey = buildEvents(data, "schedule", { both: true, onlyMe: false });
    expect([count(noGrey, "sd-bookable"), count(noGrey, "sd-only-me")]).toEqual([1, 0]);
    const noGreen = buildEvents(data, "schedule", { both: false, onlyMe: true });
    expect([count(noGreen, "sd-bookable"), count(noGreen, "sd-only-me")]).toEqual([0, 1]);
    const free = buildEvents(data, "free", { both: false, onlyMe: false });
    expect([count(free, "sd-bookable"), count(free, "sd-only-me")]).toEqual([1, 1]);
  });

  it("never shows my partner's free time alone on the everyday screen", () => {
    const bg = buildEvents(data).filter((e) => e.display === "background");
    expect(bg.some((e) => e.start >= t(10))).toBe(false); // partner alone 10–11
  });

  it("a slot of mine hidden from my partner is only mine, never green; the free screen labels it", () => {
    const hidden = {
      ...data,
      availability: [{ userId: ME, start: t(6), end: t(10), visibleTo: [] }, { userId: PARTNER, start: t(8), end: t(12) }],
    };
    expect(buildEvents(hidden).some((e) => e.classNames.includes("sd-bookable"))).toBe(false);
    const block = buildEvents(hidden, "free").find((e) => e.extendedProps?.freeBlock);
    expect(block?.extendedProps?.visibility).toBe("Only me");
    expect(block?.extendedProps?.freeBlock?.visibleTo).toEqual([]);
    // Visible to my partner by name: green as usual, labelled with their name.
    const named = { ...hidden, availability: [{ ...hidden.availability[0], visibleTo: [PARTNER] }, hidden.availability[1]] };
    expect(buildEvents(named).filter((e) => e.classNames.includes("sd-bookable"))).toHaveLength(1);
    expect(buildEvents(named, "free").find((e) => e.extendedProps?.freeBlock)?.extendedProps?.visibility).toBe("Only Partner");
    // The default (all partners): no label.
    expect(buildEvents(data, "free").find((e) => e.extendedProps?.freeBlock)?.extendedProps?.visibility).toBeUndefined();
  });

  it("with no partner, green is my own free time", () => {
    const alone = { ...data, partner: null, appointments: [] };
    const green = buildEvents(alone).filter((e) => e.classNames.includes("sd-bookable"));
    expect(green.map((e) => [e.start, e.end])).toEqual([[t(6), t(10)]]);
    expect(buildEvents(alone).some((e) => e.classNames.includes("sd-only-me"))).toBe(false);
  });

  it("marks my patients filled and the ones I assist outlined", () => {
    expect(buildEvents(data).find((e) => e.id === "a1")?.classNames).toContain("sd-appt-main");
    const assisting = { ...data, appointments: [{ ...data.appointments[0], participants: [{ userId: PARTNER, role: "main" as const }, { userId: ME, role: "assistant" as const }] }] };
    expect(buildEvents(assisting).find((e) => e.id === "a1")?.classNames).toContain("sd-appt-assistant");
  });
});

describe("buildEvents, free-time screen", () => {
  const free = buildEvents(data, "free");

  it("shows my free time as blocks I can change", () => {
    const mine = free.filter((e) => e.classNames.includes("sd-free-block"));
    expect(mine).toHaveLength(1);
    expect(mine[0]).toMatchObject({ start: t(6), end: t(10), editable: true, extendedProps: { freeBlock: { start: t(6), end: t(10) } } });
  });

  it("outlines my partner's free time only where I'm not free yet, and says whose it is", () => {
    // Partner free 8–12, busy 11–12 (their personal event); I'm free until 10: 10–11 is left to match.
    const match = free.filter((e) => e.classNames.includes("sd-free-match"));
    expect(match.map((e) => [e.start, e.end])).toEqual([[t(10), t(11)]]);
    expect(match[0].title).toBe("Partner is open");
  });

  it("labels my appointments inside my free time (where the block would hide them)", () => {
    // Free 6–10, Root canal 8–9: half way down, a quarter of the height.
    const block = free.find((e) => e.classNames.includes("sd-free-block"));
    expect(block?.extendedProps?.booked).toEqual([{ title: "Root canal", top: 0.5, height: 0.25 }]);
  });

  it("uses the same colors underneath as the everyday screen: green both free, pale grey only me", () => {
    const colors = free.filter((e) => e.classNames.includes("sd-bookable") || e.classNames.includes("sd-only-me"));
    expect(colors.map((e) => [e.start, e.end, e.classNames[0]])).toEqual([
      [t(6), t(8), "sd-only-me"],
      [t(9), t(10), "sd-bookable"],
    ]);
  });

  it("shows my appointments faded, not as blocks", () => {
    expect(free.find((e) => e.id === "a1")).toBeUndefined();
    expect(free.filter((e) => e.classNames.includes("sd-appt-faded"))).toHaveLength(1);
  });
});

describe("marking a time on the free-time screen", () => {
  it("knows where my partner is really free (marked free, not booked)", () => {
    // Partner free 8–12, busy 8–9 (Root canal) and 11–12 (their personal event).
    expect(partnerFreeOf(data)).toEqual([{ start: Date.parse(t(9)), end: Date.parse(t(11)) }]);
    expect(partnerFreeOf({ ...data, partner: null })).toEqual([]);
  });

  it("finds the green parts of a marked time, as parts of its height", () => {
    // Marking 8–12 with my partner free 9–11: green from a quarter down, half the height.
    expect(partsInside(Date.parse(t(8)), Date.parse(t(12)), partnerFreeOf(data))).toEqual([{ top: 0.25, height: 0.5 }]);
    expect(partsInside(Date.parse(t(6)), Date.parse(t(8)), partnerFreeOf(data))).toEqual([]);
  });
});

describe("initials", () => {
  it("takes the first letter of each word", () => {
    expect(initials("addison forbes  montgomery")).toBe("AFM");
  });
});
