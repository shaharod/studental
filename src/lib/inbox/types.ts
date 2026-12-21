/**
 * The Inbox (M2-H): shapes shared by the server and the browser. This file is part of the
 * CONTRACT between the parallel sessions (docs/m2h-contract.md). Change it only through the lead.
 *
 * Gmail-like: every message is read or unread, in the inbox or in the archive. Two tabs, one per
 * box: Schedule (a partner's changes to shared slots, M2-D notices) and Bookings (booking requests
 * through a link, M2-F). Later (M2-G) a patient's cancellation lands in Bookings too.
 *
 * PRIVACY: like everywhere else, patients are ids and codes; the name is read on this device only.
 */
import type { BookingRequest } from "@/lib/booking/types";
import type { ScheduleNotice } from "@/lib/schedule/types";

/** The two tabs. */
export type InboxBox = "schedule" | "bookings";

/** Unread messages in the inbox (not archived), per tab. The red count = schedule + bookings. */
export type InboxCounts = { schedule: number; bookings: number };

/** What became of a booking request. waiting = nobody decided yet and its time hasn't begun to
 *  pass (Approve / Decline possible) · approved · declined (also: cancelled on the calendar, or the
 *  link was cancelled) · expired = nobody decided before its time passed. */
export type BookingMessageStatus = "waiting" | "approved" | "declined" | "expired";

/** A booking request as a message. One per request, made when the patient requests a time. */
export type BookingMessage = {
  /** The message id (stays after Decline, which deletes the appointment). */
  id: string;
  appointmentId: string;
  patientId: string;
  patientCode: string;
  /** The procedure. */
  title: string;
  /** The requested time (ISO with the calendar's offset). */
  start: string;
  end: string;
  status: BookingMessageStatus;
  /** When it was approved / declined, or (expired) when its time ended; null while waiting. */
  decidedAt: string | null;
  /** Only while waiting: everything Approve / Decline (RequestActions) needs. */
  request: BookingRequest | null;
};

/** Fields every message has, whatever its tab. */
type MessageBase = {
  /** The message id: the notice id (Schedule) or the booking message id (Bookings). */
  id: string;
  /** When it arrived (ISO with offset). The lists are newest first by this. */
  createdAt: string;
  /** Bold = unread. Opening a message marks it read; Mark as Unread makes it bold again. */
  read: boolean;
  /** In the archive (by hand, or by itself after inbox.keepDays). */
  archived: boolean;
  /** A booking request still waiting for Approve / Decline: it never goes to the archive by itself,
   *  can't be archived by hand, and Delete first asks "Decline it?". Always false in Schedule. */
  waiting: boolean;
};

export type InboxMessage =
  | (MessageBase & { box: "schedule"; notice: ScheduleNotice })
  | (MessageBase & { box: "bookings"; booking: BookingMessage });

/** Everything for both tabs, inbox and archive together (filter by `box` and `archived`), newest
 *  first. Messages removed from the archive after inbox.archiveKeepDays are simply not there. */
export type Inbox = { messages: InboxMessage[]; counts: InboxCounts };

/** Which message an action is about. */
export type MessageRef = { box: InboxBox; id: string };
