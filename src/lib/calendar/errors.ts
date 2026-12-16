/**
 * Turns database errors into messages a person can act on.
 * The database explains itself with an error code (e.g. 23P01) and a short
 * English message; see supabase/migrations/20261210000300_scheduling.sql.
 */

export type DbError = { code?: string; message?: string };
export type ErrorLimits = { gridMin: number; minDurationMin: number; maxDurationMin: number; titleMaxLength: number };

/** `myName`: my display name, so a message about me says "You" instead of my own name. */
export function friendlyError(error: DbError, limits: ErrorLimits, myName?: string): string {
  const code = error.code ?? "";
  const msg = error.message ?? "";

  // 23P01: the "no double-booking" rule.
  if (code === "23P01") {
    return msg.includes("workspace")
      ? "Another appointment in your calendar is already at that time."
      : "That time overlaps another appointment (yours or your partner's).";
  }

  // 23514: a business rule (availability).
  if (code === "23514") {
    const who = msg.match(/^not available at that time: (.+)$/)?.[1];
    if (who) {
      const others = who.split(", ").filter((n) => n !== myName);
      const includesMe = others.length < who.split(", ").length;
      if (others.length === 0) return "You have no open slot at this time. Add one first, or pick another time.";
      const names = others.join(" and ");
      return `${includesMe ? `You and ${names} have` : `${names} ${others.length > 1 ? "have" : "has"}`} ` +
        "no open slot at this time. Pick another time, or ask them to open one.";
    }
    if (msg.includes("booking window is not free")) {
      return "One of the times is no longer free. Load the times again and pick from the list.";
    }
    if (msg.includes("you have an appointment in that time")) {
      return "You have a patient appointment in that time. Move or cancel it before removing your open slot.";
    }
  }

  // 22023: bad input.
  if (code === "22023") {
    // Booking links (migration 17). The limit is the number in the database's message.
    const limit = msg.match(/\d+/)?.[0] ?? "";
    if (msg.includes("booking dates span more than")) return `A booking link can cover at most ${limit} days.`;
    if (msg.includes("booking dates are in the past")) return "Those dates have already passed. Pick dates from today on.";
    if (msg.includes("booking dates")) return "Please check the dates: To must be on or after From.";
    if (msg.includes("at least one booking window")) return "Tick at least one time to offer.";
    if (msg.includes("too many booking windows")) return `You can offer at most ${limit} times on one link.`;
    if (msg.includes("address is too long")) return `The address can be at most ${limit} characters.`;
    if (msg.includes("note is too long")) return `The note can be at most ${limit} characters.`;
    if (msg.includes("grid")) return `Times must be on the ${limits.gridMin}-minute grid (for example :00, :${pad(limits.gridMin)}).`;
    if (msg.includes("length")) {
      return `An appointment must be between ${limits.minDurationMin} and ${limits.maxDurationMin} minutes long.`;
    }
    if (msg.includes("end must be after")) return "The end time must be after the start time.";
    if (msg.includes("partner to be the assistant")) return "You need a partner to book yourself as the assistant.";
    if (msg.includes("only to your partners")) return "You can only show your open slots to your partners.";
    if (msg.includes("does not belong")) return "That patient belongs to someone else. Pick another patient or a new one.";
    if (msg.includes("only scheduled")) return "This appointment was cancelled, so it can't be moved.";
    if (msg.includes("title is too long")) return `The procedure can be at most ${limits.titleMaxLength} characters.`;
    if (msg.includes("title")) return "Please write the procedure.";
    if (msg.includes("private booking")) return "A private booking is only you, as main.";
  }

  // 55000: a booking request whose time has passed.
  if (code === "55000" && msg.includes("lapsed")) return "This request's time has already passed.";
  // 55000 (O2): a request decided one way, then the other (e.g. a change sent later from another device).
  if (code === "55000" && msg.includes("already approved")) return "This request was already approved.";
  if (code === "55000" && msg.includes("already declined")) return "This request was already declined.";

  // 23503: a course that isn't mine (booking links).
  if (code === "23503" && msg.includes("not my course")) return "That course isn't one of yours. Pick another course.";

  // 42501: not allowed.
  if (code === "42501") {
    if (msg.includes("not your booking link")) return "This booking link isn't yours, or it was removed.";
    if (msg.includes("not a booking request")) return "This request was already handled.";
    if (msg.includes("only the owner")) return "Only the main (whose patient it is) can change this appointment.";
    if (msg.includes("not your appointment")) return "Only the people in this appointment can change it.";
    if (msg.includes("not your partner")) return "That person isn't your partner any more.";
    return "Your login has expired. Please log in again.";
  }

  return "Something went wrong. Please try again.";
}

function pad(n: number): string {
  return String(n).padStart(2, "0");
}
