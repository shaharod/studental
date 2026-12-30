import { describe, expect, it } from "vitest";
import { SETUP_STEPS, setupTips, type SetupStep, type StepState } from "./setup-tips";

const todo: StepState = { done: false, hidden: false, possible: true };
const all = (over: Partial<Record<SetupStep, Partial<StepState>>> = {}) =>
  Object.fromEntries(SETUP_STEPS.map((s) => [s, { ...todo, ...over[s] }])) as Record<SetupStep, StepState>;

describe("setupTips", () => {
  it("shows what's left, in order, and counts what's done", () => {
    const r = setupTips(all({ install: { done: true }, invitePartner: { done: true } }));
    expect(r).toEqual({ show: ["secondDevice", "notifications", "addCourses"], done: 2, total: SETUP_STEPS.length });
  });
  it("a hidden tip doesn't show and isn't done; one that can't be done here doesn't show", () => {
    const r = setupTips(all({ install: { hidden: true }, notifications: { possible: false } }));
    expect(r.show).toEqual(["secondDevice", "invitePartner", "addCourses"]);
    expect(r.done).toBe(0);
  });
});
