/**
 * Turns database errors into messages a person can act on.
 * The database explains itself with an error code (e.g. 23P01) and a short
 * English message; see supabase/migrations/20261210000300_scheduling.sql.
 */
import { NO_LINKS_MESSAGE } from "@/lib/text/no-links";

export type DbError = { code?: string; message?: string };
export type ErrorLimits = { minDurationMin: number; maxDurationMin: number; titleMaxLength: number };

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
    // Anti-scam (migration 27): links refused in procedure names, the booking address and note.
    if (msg.includes("web addresses are not allowed")) return NO_LINKS_MESSAGE;
    // Booking links (migration 17). The limit is the number in the database's message.
    const limit = msg.match(/\d+/)?.[0] ?? "";
    if (msg.includes("booking dates span more than")) return `A booking link can cover at most ${limit} days.`;
    if (msg.includes("booking dates are in the past")) return "Those dates have already passed. Pick dates from today on.";
    if (msg.includes("booking dates")) return "Please check the dates: To must be on or after From.";
    if (msg.includes("at least one booking window")) return "Tick at least one time to offer.";
    // Week templates (migration 21, M2-D).
    if (msg.includes("template dates span more than")) return `A template can be applied to at most ${limit} days at once.`;
    if (msg.includes("template dates")) return "Please check the dates: To must be on or after From.";
    if (msg.includes("template name is too long")) return `The template name can be at most ${limit} characters.`;
    if (msg.includes("template name is missing")) return "Please give the template a name.";
    if (msg.includes("at least one row")) return "Add at least one row to the template.";
    if (msg.includes("too many template rows")) return `A template can have at most ${limit} rows.`;
    if (msg.includes("too many templates")) return `You can keep at most ${limit} templates.`;
    if (msg.includes("template rows overlap")) return "Two rows overlap on the same day. Change their times.";
    if (msg.includes("template row is not valid")) return "Please check each row's day and times.";
    if (msg.includes("notice answer")) return "Something went wrong. Please try again.";
    if (msg.includes("too many booking windows")) return `You can offer at most ${limit} times on one link.`;
    if (msg.includes("address is too long")) return `The address can be at most ${limit} characters.`;
    if (msg.includes("note is too long")) return `The note can be at most ${limit} characters.`;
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

  // 55000 (M2-D): a schedule notice already answered (e.g. on another device).
  if (code === "55000" && msg.includes("notice already answered")) return "This notice was already answered.";
  if (code === "55000" && msg.includes("nothing to open")) return "There is nothing left to open.";

  // 55000: a booking request whose time has passed.
  if (code === "55000" && msg.includes("still waiting")) return "Approve or decline this request first.";
  if (code === "42501" && msg.includes("not a message of yours")) return "This message is no longer in your inbox.";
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
    if (msg.includes("not your template")) return "This template isn't yours, or it was deleted.";
    if (msg.includes("not your notice")) return "This notice was already removed.";
    return "Your login has expired. Please log in again.";
  }

  return "Something went wrong. Please try again.";
}
