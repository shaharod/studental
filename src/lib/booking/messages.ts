/**
 * The texts Meredith sends a patient (M2-F; friendlier since 2027-01-01), and the link statuses she sees.
 * Built on her device: the patient's name is only in the message sent from her phone.
 * A message never has the patient's code or the procedure: those are on the page the link opens.
 * The words live in the catalog (area `booking`); pass `T = t.booking` for the user's language
 * (English when left out).
 */
import { formatAs, formatTime, type FormatOptions } from "@/lib/i18n/format";
import type { Messages } from "@/lib/i18n/messages";
import { en } from "@/lib/i18n/messages/booking";
import type { BookingLinkStatus } from "./types";

type BookingTexts = Messages["booking"];

/** The first word of a name ("Lexie Hunt" -> "Lexie"); empty when there is no name. */
export function firstName(name: string | undefined): string {
  return (name ?? "").trim().split(/\s+/)[0] ?? "";
}

/** Create Link: the link to pick a time. */
export function inviteMessage(name: string | undefined, link: string, T: BookingTexts = en): string {
  return T.whatsapp.invite(T.whatsapp.greeting(firstName(name)), link);
}

/** Approve, or booked by the student: the day, the time, and the link to the appointment's page. */
export function confirmMessage(name: string | undefined, start: string, link: string, o: FormatOptions, T: BookingTexts = en): string {
  return T.whatsapp.confirm(T.whatsapp.greeting(firstName(name)), formatAs("fullDay", start, o), formatTime(start, o), link);
}

/** Decline: the same link again. */
export function declineMessage(name: string | undefined, link: string, T: BookingTexts = en): string {
  return T.whatsapp.decline(T.whatsapp.greeting(firstName(name)), link);
}

/** A link's status in the list on the patient's page (English; screens use `t.booking.linkStatus`). */
export const LINK_STATUS_LABEL: Record<BookingLinkStatus, string> = en.linkStatus;

/** The dashed block on the calendar: "Waiting · Filling · Lexie" (or the code without a name). */
export function waitingTitle(procedure: string | null, patient: string | null, T: BookingTexts = en): string {
  return [T.waiting, procedure, patient].filter(Boolean).join(" · ");
}
