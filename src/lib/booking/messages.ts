/**
 * The texts Meredith sends a patient on WhatsApp (M2-F), and the link statuses she sees.
 * Built on her device: the patient's name is only in the message sent from her phone.
 * The words live in the catalog (area `booking`); pass `T = t.booking` for the user's language
 * (English when left out).
 */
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

/** Approve. `when` = "Tue 17 Dec, 10:00–13:00". */
export function confirmMessage(name: string | undefined, when: string, address: string | null, T: BookingTexts = en): string {
  return T.whatsapp.confirm(T.whatsapp.greeting(firstName(name)), when, address);
}

/** Decline: the same link again. */
export function declineMessage(name: string | undefined, link: string, T: BookingTexts = en): string {
  return T.whatsapp.decline(T.whatsapp.greeting(firstName(name)), link);
}

/** The message with the patient's code on its own last line (while names are off: it says who the chat is with). */
export function withCode(message: string, code: string, T: BookingTexts = en): string {
  return `${message}\n${T.whatsapp.yourCode(code)}`;
}

/** A link's status in the list on the patient's page (English; screens use `t.booking.linkStatus`). */
export const LINK_STATUS_LABEL: Record<BookingLinkStatus, string> = en.linkStatus;

/** The dashed block on the calendar: "Waiting · Filling · Lexie" (or the code without a name). */
export function waitingTitle(procedure: string | null, patient: string | null, T: BookingTexts = en): string {
  return [T.waiting, procedure, patient].filter(Boolean).join(" · ");
}
