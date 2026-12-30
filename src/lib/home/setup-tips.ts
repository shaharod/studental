/**
 * "Finish Setting Up": the five setup steps, how many are done, which are still to do (Account Settings shows
 * all of those) and which of them Home shows. Pure (no browser). A step closed with × isn't done, only not
 * shown on Home; one that can't be done on this device shows all the same (the screens say why).
 */
export const SETUP_STEPS = ["install", "secondDevice", "notifications", "invitePartner", "addCourses"] as const;
export type SetupStep = (typeof SETUP_STEPS)[number];

export type StepState = {
  done: boolean;
  /** Closed with its ×: not on Home. */
  hidden: boolean;
};

export type SetupSteps = {
  /** Not done yet, closed ones too, in order. */
  toDo: SetupStep[];
  /** What Home shows: to do and not closed. None = no section there. */
  onHome: SetupStep[];
  done: number;
  total: number;
};

/** A step that couldn't be checked just now (null, e.g. offline) is left out and doesn't count as done. */
export function setupSteps(steps: Record<SetupStep, StepState | null>): SetupSteps {
  const toDo = SETUP_STEPS.filter((s) => steps[s]?.done === false);
  return {
    toDo,
    onHome: toDo.filter((s) => !steps[s]?.hidden),
    done: SETUP_STEPS.filter((s) => steps[s]?.done).length,
    total: SETUP_STEPS.length,
  };
}
