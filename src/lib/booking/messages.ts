/**
 * The texts Meredith sends a patient on WhatsApp (M2-F), and the link statuses she sees.
 * Built on her device: the patient's name is only in the message sent from her phone.
 */
import type { BookingLinkStatus } from "./types";

/** The first word of a name ("Lexie Hunt" -> "Lexie"); empty when there is no name. */
export function firstName(name: string | undefined): string {
  return (name ?? "").trim().split(/\s+/)[0] ?? "";
}

function hi(name: string | undefined): string {
  const first = firstName(name);
  return first ? `Hi ${first}` : "Hi";
}

/** Create Link: the link to pick a time. */
export function inviteMessage(name: string | undefined, link: string): string {
  return `${hi(name)}, please choose a time for your appointment: ${link}`;
}

/** Approve. `when` = "Tue 17 Dec, 10:00–13:00". */
export function confirmMessage(name: string | undefined, when: string, address: string | null): string {
  return `${hi(name)}, your appointment is confirmed: ${when}${address ? `, ${address}` : ""}.`;
}

/** Decline: the same link again. */
export function declineMessage(name: string | undefined, link: string): string {
  return `${hi(name)}, that time doesn't work, please pick another: ${link}`;
}

/** A link's status in the list on the patient's page. */
export const LINK_STATUS_LABEL: Record<BookingLinkStatus, string> = {
  open: "Waiting for the patient",
  requested: "Waiting for you",
  booked: "Booked",
  expired: "Expired",
  cancelled: "Cancelled",
};

/** The dashed block on the calendar: "Waiting · Filling · Lexie" (or the code without a name). */
export function waitingTitle(procedure: string | null, patient: string | null): string {
  return ["Waiting", procedure, patient].filter(Boolean).join(" · ");
}
