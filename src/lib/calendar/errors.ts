/**
 * Turns database errors into messages a person can act on.
 * The database explains itself with an error code (e.g. 23P01) and a short
 * English message; see supabase/migrations/20261210000300_scheduling.sql.
 */

export type DbError = { code?: string; message?: string };
export type ErrorLimits = { gridMin: number; minDurationMin: number; maxDurationMin: number };

export function friendlyError(error: DbError, limits: ErrorLimits): string {
  const code = error.code ?? "";
  const msg = error.message ?? "";

  // 23P01: the "no double-booking" rule.
  if (code === "23P01") {
    return msg.includes("workspace")
      ? "Another appointment in your workspace is already at that time."
      : "That time overlaps another appointment (yours or your partner's).";
  }

  // 23514: a business rule (availability).
  if (code === "23514") {
    const who = msg.match(/^not available at that time: (.+)$/)?.[1];
    if (who) {
      return `${who} ${who.includes(",") ? "are" : "is"} not marked as free at that time. ` +
        "Add free time first, or book without your partner.";
    }
    if (msg.includes("you have an appointment in that time")) {
      return "You have a patient appointment in that time. Move or cancel it before removing your free time.";
    }
  }

  // 22023: bad input.
  if (code === "22023") {
    if (msg.includes("grid")) return `Times must be on the ${limits.gridMin}-minute grid (for example :00, :${pad(limits.gridMin)}).`;
    if (msg.includes("length")) {
      return `An appointment must be between ${limits.minDurationMin} and ${limits.maxDurationMin} minutes long.`;
    }
    if (msg.includes("end must be after")) return "The end time must be after the start time.";
    if (msg.includes("partner to be the assistant")) return "You need a partner in your workspace to book yourself as the assistant.";
    if (msg.includes("does not belong")) return "That patient belongs to someone else. Pick another patient or a new one.";
    if (msg.includes("only scheduled")) return "This appointment was cancelled, so it can't be moved.";
  }

  // 42501: not allowed.
  if (code === "42501") {
    if (msg.includes("not your appointment")) return "Only the people in this appointment can change it.";
    return "Your login has expired. Please log in again.";
  }

  return "Something went wrong. Please try again.";
}

function pad(n: number): string {
  return String(n).padStart(2, "0");
}
