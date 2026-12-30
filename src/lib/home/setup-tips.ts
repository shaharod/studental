/**
 * "Finish Setting Up" on Home: the five setup steps, how many are done, and which still show as tips.
 * Pure (no browser). A hidden tip doesn't show and doesn't count as done; when none shows, the section goes.
 */
export const SETUP_STEPS = ["install", "secondDevice", "notifications", "invitePartner", "addCourses"] as const;
export type SetupStep = (typeof SETUP_STEPS)[number];

export type StepState = {
  done: boolean;
  /** Hidden with its ×. */
  hidden: boolean;
  /** Can it be done here at all? (e.g. notifications in a browser that has none) */
  possible: boolean;
};

export function setupTips(steps: Record<SetupStep, StepState>): { show: SetupStep[]; done: number; total: number } {
  return {
    show: SETUP_STEPS.filter((s) => !steps[s].done && !steps[s].hidden && steps[s].possible),
    done: SETUP_STEPS.filter((s) => steps[s].done).length,
    total: SETUP_STEPS.length,
  };
}
