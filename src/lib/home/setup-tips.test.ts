import { describe, expect, it } from "vitest";
import { SETUP_STEPS, setupSteps, type SetupStep, type StepState } from "./setup-tips";

const left: StepState = { done: false, hidden: false };
const all = (over: Partial<Record<SetupStep, Partial<StepState> | null>> = {}) =>
  Object.fromEntries(SETUP_STEPS.map((s) => [s, over[s] === null ? null : { ...left, ...over[s] }])) as Record<SetupStep, StepState | null>;

describe("setupSteps", () => {
  it("lists what's left, in order, and counts what's done", () => {
    const r = setupSteps(all({ install: { done: true }, invitePartner: { done: true } }));
    const rest = ["secondDevice", "notifications", "addCourses"];
    expect(r).toEqual({ toDo: rest, onHome: rest, done: 2, total: SETUP_STEPS.length });
  });
  it("a step this device can't do (phone browser: second device) is not in the total", () => {
    const r = setupSteps(all({ secondDevice: null }), ["secondDevice"]);
    expect(r.total).toBe(SETUP_STEPS.length - 1);
    expect(r.toDo).not.toContain("secondDevice");
  });
  it("a closed step leaves Home only: it is still to do, and not done", () => {
    const r = setupSteps(all({ install: { hidden: true } }));
    expect(r.toDo).toEqual([...SETUP_STEPS]);
    expect(r.onHome).toEqual(SETUP_STEPS.filter((s) => s !== "install"));
    expect(r.done).toBe(0);
  });
  it("a step done after it was closed is done", () => {
    const r = setupSteps(all({ addCourses: { done: true, hidden: true } }));
    expect(r.toDo).not.toContain("addCourses");
    expect(r.done).toBe(1);
  });
  it("a step that couldn't be checked is neither shown nor done", () => {
    const r = setupSteps(all({ secondDevice: null }));
    expect(r.toDo).not.toContain("secondDevice");
    expect(r.done).toBe(0);
  });
});
