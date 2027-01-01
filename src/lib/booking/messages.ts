/**
 * The texts Meredith sends a patient (M2-F; friendlier since 2027-01-01), and the link statuses she sees.
 * A message never has the patient's name, code or procedure, and no "Hi" (user, 2027-01-01): the details are on the page the link opens.
 * The words live in the catalog (area `booking`); pass `T = t.booking` for the user's language
 * (English when left out).
 */
import { formatAs, formatTime, type FormatOptions } from "@/lib/i18n/format";
import type { Messages } from "@/lib/i18n/messages";
import { en } from "@/lib/i18n/messages/booking";
import type { BookingLinkStatus } from "./types";

type BookingTexts = Messages["booking"];

/** Create Link: the link to pick a time. */
export function inviteMessage(link: string, T: BookingTexts = en): string {
  return T.whatsapp.invite(link);
}

/** Approve, or booked by the student: the day, the time, and the link to the appointment's page. */
export function confirmMessage(start: string, link: string, o: FormatOptions, T: BookingTexts = en): string {
  return T.whatsapp.confirm(formatAs("fullDay", start, o), formatTime(start, o), link);
}

/** Decline: the same link again. */
export function declineMessage(link: string, T: BookingTexts = en): string {
  return T.whatsapp.decline(link);
}

/** A link's status in the list on the patient's page (English; screens use `t.booking.linkStatus`). */
export const LINK_STATUS_LABEL: Record<BookingLinkStatus, string> = en.linkStatus;

/** The dashed block on the calendar: "Waiting · Filling · Lexie" (or the code without a name). */
export function waitingTitle(procedure: string | null, patient: string | null, T: BookingTexts = en): string {
  return [T.waiting, procedure, patient].filter(Boolean).join(" · ");
}
