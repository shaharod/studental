import { describe, expect, it } from "vitest";
import { appointmentShown, buildEvents, DEFAULT_SHOW, joinNames, NO_TITLE, partnerFreeOf, partsInside, segmentsOf } from "./events";
import type { CalendarData } from "./types";

const ME = "11111111-1111-4111-8111-111111111111";
const PARTNER = "22222222-2222-4222-8222-222222222222";
const PATIENT = "33333333-3333-4333-8333-333333333333";
const t = (h: number) => new Date(Date.UTC(2030, 0, 6, h)).toISOString();

const data: CalendarData = {
  me: { id: ME, name: "Me" },
  partners: [{ id: PARTNER, name: "Partner" }],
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
  it("shows the procedure and who's with me, never the patient", () => {
    const block = buildEvents(data).find((e) => e.id === "a1");
    expect(block?.title).toBe("Root canal");
    expect(block?.extendedProps?.subtitle).toBe("with Partner");
    expect(JSON.stringify(block)).not.toContain("P-AAAA");
    const assisting = { ...data, appointments: [{ ...data.appointments[0], participants: [{ userId: PARTNER, role: "main" as const }, { userId: ME, role: "assistant" as const }] }] };
    expect(buildEvents(assisting).find((e) => e.id === "a1")?.extendedProps?.subtitle).toBe("Assisting Partner");
    const alone = { ...data, appointments: [{ ...data.appointments[0], participants: [{ userId: ME, role: "main" as const }] }] };
    expect(buildEvents(alone).find((e) => e.id === "a1")?.extendedProps?.subtitle).toBe("No partner");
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

  it("everyday screen: green where both are really free (named), pale grey (Just Mine) only when ticked", () => {
    const bg = (show = DEFAULT_SHOW) => buildEvents(data, "schedule", show).filter((e) => e.display === "background");
    // Me free 6–10 but busy 8–9; partner free from 8: only me 6–8, both 9–10.
    expect(bg()).toEqual([{ start: t(9), end: t(10), display: "background", title: "Partner", classNames: ["sd-bookable"] }]);
    expect(bg({ ...DEFAULT_SHOW, showJustMine: true })).toEqual([
      { start: t(6), end: t(8), display: "background", classNames: ["sd-only-me"] },
      { start: t(9), end: t(10), display: "background", title: "Partner", classNames: ["sd-bookable"] },
    ]);
  });

  it("can hide a partner's green and appointments on the everyday screen, but never on the free-time screen", () => {
    const count = (events: ReturnType<typeof buildEvents>, c: string) => events.filter((e) => e.classNames.includes(c)).length;
    const hidden = { ...DEFAULT_SHOW, hiddenShared: [PARTNER], hiddenWith: [PARTNER] };
    const schedule = buildEvents(data, "schedule", hidden);
    expect([count(schedule, "sd-bookable"), count(schedule, "sd-appt")]).toEqual([0, 0]);
    const free = buildEvents(data, "free", hidden);
    expect([count(free, "sd-bookable"), count(free, "sd-only-me")]).toEqual([1, 1]);
  });

  it("never shows my partner's free time alone on the everyday screen", () => {
    const bg = buildEvents(data).filter((e) => e.display === "background");
    expect(bg.some((e) => e.start >= t(10))).toBe(false); // partner alone 10–11
  });

  it("a slot of mine hidden from my partner is only mine, never green; the free screen labels who sees each slot", () => {
    const hidden = {
      ...data,
      availability: [{ userId: ME, start: t(6), end: t(10), visibleTo: [] }, { userId: PARTNER, start: t(8), end: t(12) }],
    };
    expect(buildEvents(hidden).some((e) => e.classNames.includes("sd-bookable"))).toBe(false);
    const block = buildEvents(hidden, "free").find((e) => e.extendedProps?.freeBlock);
    expect(block?.extendedProps?.visibility).toBe("Visible to: Only me");
    expect(block?.extendedProps?.freeBlock?.visibleTo).toEqual([]);
    // Visible to my partner by name: green as usual, labelled with their name.
    const named = { ...hidden, availability: [{ ...hidden.availability[0], visibleTo: [PARTNER] }, hidden.availability[1]] };
    expect(buildEvents(named).filter((e) => e.classNames.includes("sd-bookable"))).toHaveLength(1);
    expect(buildEvents(named, "free").find((e) => e.extendedProps?.freeBlock)?.extendedProps?.visibility).toBe("Visible to: Partner");
    // The default (all partners): "Visible to: Everyone".
    expect(buildEvents(data, "free").find((e) => e.extendedProps?.freeBlock)?.extendedProps?.visibility).toBe("Visible to: Everyone");
  });

  it("with no partner, green is my own free time", () => {
    const alone = { ...data, partners: [], availability: data.availability.filter((b) => b.userId === ME), appointments: [] };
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
    expect(partnerFreeOf({ ...data, partners: [] })).toEqual([]);
    expect(partnerFreeOf(data, [])).toEqual([]); // a slot only I see never turns green
  });

  it("finds the green parts of a marked time, as parts of its height", () => {
    // Marking 8–12 with my partner free 9–11: green from a quarter down, half the height.
    expect(partsInside(Date.parse(t(8)), Date.parse(t(12)), partnerFreeOf(data))).toEqual([{ top: 0.25, height: 0.5 }]);
    expect(partsInside(Date.parse(t(6)), Date.parse(t(8)), partnerFreeOf(data))).toEqual([]);
  });
});

describe("several partners", () => {
  const OWEN = "44444444-4444-4444-8444-444444444444";
  const many: CalendarData = {
    me: { id: ME, name: "Me" },
    partners: [
      { id: PARTNER, name: "Lexie" },
      { id: OWEN, name: "Owen" },
    ],
    availability: [
      { userId: ME, start: t(6), end: t(12) },
      { userId: PARTNER, start: t(7), end: t(10) },
      { userId: OWEN, start: t(9), end: t(14) },
    ],
    appointments: [
      {
        id: "d", kind: "patient", ownerUserId: ME, patientId: PATIENT, patientCode: "P-AAAA", title: "Filling",
        start: t(13), end: t(14), participants: [{ userId: ME, role: "main" }, { userId: PARTNER, role: "assistant" }],
      },
      {
        id: "solo", kind: "patient", ownerUserId: ME, patientId: PATIENT, patientCode: "P-AAAA", title: "Exam",
        start: t(15), end: t(16), participants: [{ userId: ME, role: "main" }],
      },
    ],
  };
  const green = (show = DEFAULT_SHOW) =>
    buildEvents(many, "schedule", show)
      .filter((e) => e.classNames.includes("sd-bookable"))
      .map((e) => [e.start, e.end, e.title]);

  it("cuts time by who is open; green is one block naming them", () => {
    // Me 6–12; Lexie 7–10; Owen 9–14.
    // Me 6–12; Lexie 7–10; Owen 9–14. Neighbours with the same people are joined.
    const h = (n: number) => Date.parse(t(n));
    expect(segmentsOf(many).map((s) => [s.start, s.end, s.kind, s.partners])).toEqual([
      [h(6), h(7), "mine", []],
      [h(7), h(9), "both", [PARTNER]],
      [h(9), h(10), "both", [PARTNER, OWEN]],
      [h(10), h(12), "both", [OWEN]],
      [h(12), h(14), "partner", [OWEN]], // the Filling 13–14 is with Lexie, so Owen is still open
    ]);
    // One green block 7–12 (several partners share parts of it), naming everyone in it.
    expect(green()).toEqual([[t(7), t(12), "Lexie · Owen"]]);
  });

  it("hides one partner's green and keeps the other's", () => {
    expect(green({ ...DEFAULT_SHOW, hiddenShared: [PARTNER] })).toEqual([[t(9), t(12), "Owen"]]); // joined into one
  });

  it("a slot visible only to Owen is never green with Lexie", () => {
    const onlyNoa = { ...many, availability: [{ ...many.availability[0], visibleTo: [OWEN] }, ...many.availability.slice(1)] };
    const g = buildEvents(onlyNoa).filter((e) => e.classNames.includes("sd-bookable")).map((e) => [e.start, e.end, e.title]);
    expect(g).toEqual([[t(9), t(12), "Owen"]]);
  });

  it("filters appointments by partner and 'Without a Partner'", () => {
    const ids = (show = DEFAULT_SHOW) => buildEvents(many, "schedule", show).filter((e) => e.classNames.includes("sd-appt")).map((e) => e.id);
    expect(ids()).toEqual(["d", "solo"]);
    expect(ids({ ...DEFAULT_SHOW, hiddenWith: [PARTNER] })).toEqual(["solo"]);
    expect(ids({ ...DEFAULT_SHOW, hiddenWith: [OWEN] })).toEqual(["d", "solo"]);
    expect(ids({ ...DEFAULT_SHOW, hideSolo: true })).toEqual(["d"]);
  });

  it("always shows appointments with a former partner", () => {
    const former = { ...many.appointments[0], participants: [{ userId: ME, role: "main" as const }, { userId: "gone", role: "assistant" as const }] };
    expect(appointmentShown(former, ME, [PARTNER, OWEN], { ...DEFAULT_SHOW, hiddenWith: [PARTNER, OWEN], hideSolo: true })).toBe(true);
  });

  it("dashes partners' open time I haven't matched, saying who", () => {
    const match = buildEvents(many, "free").filter((e) => e.classNames.includes("sd-free-match"));
    expect(match.map((e) => [e.start, e.end, e.title])).toEqual([[t(12), t(14), "Owen is open"]]);
  });
});

describe("joinNames", () => {
  it("joins first names", () => {
    expect([joinNames([]), joinNames(["Lexie"]), joinNames(["Lexie", "Owen"]), joinNames(["A", "B", "C"])]).toEqual([
      "",
      "Lexie",
      "Lexie and Owen",
      "A, B and C",
    ]);
  });
});
