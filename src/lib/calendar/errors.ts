/**
 * Turns database errors into messages a person can act on.
 * The database explains itself with an error code (e.g. 23P01) and a short
 * English message; see supabase/migrations/20261210000300_scheduling.sql.
 * The database stays English; the words a person sees come from the catalog (area `errors`)
 * in the caller's language: pass `t` (server actions: `await getT()`).
 */
import { getMessages, type Messages } from "@/lib/i18n/messages";

export type DbError = { code?: string; message?: string };
export type ErrorLimits = { minDurationMin: number; maxDurationMin: number; titleMaxLength: number };

/** English, for callers that don't pass `t` yet. */
const english = () => getMessages("en", null);

/** `myName`: my display name, so a message about me says "You" instead of my own name. */
export function friendlyError(error: DbError, limits: ErrorLimits, myName?: string, t: Messages = english()): string {
  const e = t.errors;
  const code = error.code ?? "";
  const msg = error.message ?? "";

  // 23P01: the "no double-booking" rule.
  if (code === "23P01") return msg.includes("workspace") ? e.overlapWorkspace : e.overlap;

  // 23514: a business rule (availability).
  if (code === "23514") {
    const who = msg.match(/^not available at that time: (.+)$/)?.[1];
    if (who) {
      const all = who.split(", ");
      const others = all.filter((n) => n !== myName);
      if (others.length === 0) return e.noSlotMe;
      return e.noSlotOthers(t.common.joinNames(others), others.length, others.length < all.length);
    }
    if (msg.includes("booking window is not free")) return e.windowTaken;
    if (msg.includes("you have an appointment in that time")) return e.appointmentInSlot;
  }

  // 22023: bad input.
  if (code === "22023") {
    // Anti-scam (migration 27): links refused in procedure names, the booking address and note.
    if (msg.includes("web addresses are not allowed")) return e.noLinks;
    // Booking links (migration 17). The limit is the number in the database's message.
    const limit = msg.match(/\d+/)?.[0] ?? "";
    if (msg.includes("booking dates span more than")) return e.bookingSpan(limit);
    if (msg.includes("booking dates are in the past")) return e.bookingPast;
    if (msg.includes("booking dates")) return e.datesOrder;
    if (msg.includes("at least one booking window")) return e.bookingNoWindow;
    // Week templates (migration 21, M2-D).
    if (msg.includes("template dates span more than")) return e.templateSpan(limit);
    if (msg.includes("template dates")) return e.datesOrder;
    if (msg.includes("template name is too long")) return e.templateNameLong(limit);
    if (msg.includes("template name is missing")) return e.templateNameMissing;
    if (msg.includes("at least one row")) return e.templateNoRow;
    if (msg.includes("too many template rows")) return e.templateRowsMany(limit);
    if (msg.includes("too many templates")) return e.templatesMany(limit);
    if (msg.includes("template rows overlap")) return e.templateRowsOverlap;
    if (msg.includes("template row is not valid")) return e.templateRowBad;
    if (msg.includes("notice answer")) return e.generic;
    if (msg.includes("too many booking windows")) return e.bookingWindowsMany(limit);
    if (msg.includes("address is too long")) return e.addressLong(limit);
    if (msg.includes("note is too long")) return e.noteLong(limit);
    if (msg.includes("length")) return e.appointmentLength(limits.minDurationMin, limits.maxDurationMin);
    if (msg.includes("end must be after")) return e.endAfterStart;
    if (msg.includes("partner to be the assistant")) return e.assistantNeedsPartner;
    if (msg.includes("only to your partners")) return e.visibleOnlyPartners;
    if (msg.includes("does not belong")) return e.patientNotYours;
    if (msg.includes("only scheduled")) return e.cancelledCantMove;
    if (msg.includes("title is too long")) return e.titleLong(limits.titleMaxLength);
    if (msg.includes("title")) return e.titleMissing;
    if (msg.includes("private booking")) return e.privateBooking;
  }

  // 55000 (M2-D): a schedule notice already answered (e.g. on another device).
  if (code === "55000" && msg.includes("notice already answered")) return e.noticeAnswered;
  if (code === "55000" && msg.includes("nothing to open")) return e.nothingToOpen;

  // 55000: a booking request whose time has passed.
  if (code === "55000" && msg.includes("still waiting")) return e.requestStillWaiting;
  if (code === "42501" && msg.includes("not a message of yours")) return e.messageGone;
  if (code === "55000" && msg.includes("lapsed")) return e.requestLapsed;
  // 55000 (O2): a request decided one way, then the other (e.g. a change sent later from another device).
  if (code === "55000" && msg.includes("already approved")) return e.requestApproved;
  if (code === "55000" && msg.includes("already declined")) return e.requestDeclined;

  // 23503: a course that isn't mine (booking links).
  if (code === "23503" && msg.includes("not my course")) return e.courseNotYours;

  // 42501: not allowed.
  if (code === "42501") {
    if (msg.includes("not your booking link")) return e.bookingLinkNotYours;
    if (msg.includes("not a booking request")) return e.requestHandled;
    if (msg.includes("only the owner")) return e.onlyOwner;
    if (msg.includes("not your appointment")) return e.onlyParticipants;
    if (msg.includes("not your partner")) return e.notPartner;
    if (msg.includes("not your template")) return e.templateNotYours;
    if (msg.includes("not your notice")) return e.noticeRemoved;
    return e.loginExpired;
  }

  return e.generic;
}
