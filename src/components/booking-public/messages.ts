/**
 * The texts on the patient's booking page (English for now; Hebrew comes with the rest of the app).
 * `first` is the owner's first name. Never a procedure, patient name, phone or code.
 */
import type { PublicRequestResult } from "@/lib/booking/types";

export const BOOKING_TEXT = {
  title: (ownerName: string) => `Your Appointment with ${ownerName}`,
  titleNoName: "Your Appointment",
  calendarTitle: (ownerName: string) => `Appointment with ${ownerName}`,
  chooseDay: "Choose a day",
  chooseTime: "Choose a time",
  confirm: (when: string) => `${when}. Request this time?`,
  request: "Request",
  back: "Back",
  noTimes: (first: string) => `No times are free on this link right now. Please contact ${first}.`,
  waitingLabel: "Waiting",
  waiting: (first: string) => `Request sent. ${first} will confirm on WhatsApp.`,
  confirmedLabel: "Confirmed",
  confirmed: "Your appointment is confirmed.",
  addToCalendar: "Add to My Calendar",
  contact: (first: string) => `To cancel or change, contact ${first}.`,
  inactive: (first: string | null) =>
    first ? `This link is no longer active. Please contact ${first}.` : "This link is no longer active. Please contact the person who sent it.",
} as const;

/** What the patient sees when a Request doesn't go through. */
export const REQUEST_FAILED: Record<Exclude<PublicRequestResult, { ok: true }>["reason"], string> = {
  taken: "Sorry, someone just took that time. Please choose another.",
  inactive: "This link is no longer active.",
  too_many_tries: "Too many tries. Please wait a few minutes and try again.",
  not_human: "We couldn't check that you're a person. Please try again.",
  error: "Something went wrong. Please try again.",
};
