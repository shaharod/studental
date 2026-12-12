/**
 * Progress per requirement and per course, from logged procedures.
 * Pure code (no database), so it can be tested on its own.
 */
import type { Course, LogEntry, Requirement } from "./types";

export type RequirementProgress = {
  requirement: Requirement;
  /** Logged procedures for this requirement (extras beyond the count included). */
  done: number;
  /** Still to do (never below 0). */
  left: number;
  /** 0–100, capped at 100. */
  percent: number;
  /** Reached doneAtPercent (normally 100 = complete). */
  complete: boolean;
};

export type CourseProgress = {
  course: Course;
  requirements: RequirementProgress[];
  /** Sum of the counts asked for. */
  required: number;
  /** Done towards them: extras on one requirement don't make up for another. */
  done: number;
  left: number;
  percent: number;
  /** Every requirement is complete (and there is at least one). */
  complete: boolean;
};

function percentOf(done: number, required: number): number {
  if (required <= 0) return 0;
  return Math.min(100, Math.floor((done / required) * 100));
}

export function requirementProgress(requirement: Requirement, logs: LogEntry[], doneAtPercent: number): RequirementProgress {
  const done = logs.filter((l) => l.requirementId === requirement.id).length;
  const percent = percentOf(done, requirement.requiredCount);
  return {
    requirement,
    done,
    left: Math.max(0, requirement.requiredCount - done),
    percent,
    complete: percent >= doneAtPercent,
  };
}

export function courseProgress(
  course: Course,
  requirements: Requirement[],
  logs: LogEntry[],
  doneAtPercent: number,
): CourseProgress {
  const rows = requirements
    .filter((r) => r.courseId === course.id)
    .map((r) => requirementProgress(r, logs, doneAtPercent));
  const required = rows.reduce((sum, r) => sum + r.requirement.requiredCount, 0);
  const done = rows.reduce((sum, r) => sum + Math.min(r.done, r.requirement.requiredCount), 0);
  const percent = percentOf(done, required);
  return {
    course,
    requirements: rows,
    required,
    done,
    left: required - done,
    percent,
    complete: rows.length > 0 && rows.every((r) => r.complete),
  };
}

/** "as main", "as assistant", "main or assistant". */
export function countsAsLabel(countsAs: Requirement["countsAs"]): string {
  return { main: "As main", assistant: "As assistant", either: "Main or assistant" }[countsAs];
}
