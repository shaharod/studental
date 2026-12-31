/**
 * Booking links (M2-F): the shared shapes. This file is the CONTRACT between the parallel
 * sessions (see docs/booking-contract.md). Change it only through booking-lead.
 *
 * PRIVACY: nothing here carries a patient name or phone. Patients are ids and codes; the name
 * and phone are read on the main's device only (to build the WhatsApp message).
 */

/** One time window: an ISO start and end with offset, e.g. "2026-12-20T08:00:00+02:00". */
export type BookingWindow = { start: string; end: string };

/** A link's state, as Meredith sees it on the patient's page.
 *  open = waiting for the patient to pick · requested = the patient picked, waiting for Meredith ·
 *  booked = Meredith approved · cancelled = Meredith cancelled it, a newer link replaced it, or its
 *  appointment was cancelled · expired = its date range is over and nothing was booked. */
export type BookingLinkStatus = "open" | "requested" | "booked" | "cancelled" | "expired";

/** What Meredith fills in on Send Booking Link. */
export type CreateBookingLinkInput = {
  patientId: string;
  /** The procedure (an appointment title); the patient sees it once the appointment is confirmed. */
  title: string;
  durationMin: number;
  /** A partner who assists (optional). Windows are then times we are both open. */
  partnerId: string | null;
  /** One of the main's courses (optional), like Add Course on New Appointment. */
  courseId: string | null;
  /** Calendar dates "YYYY-MM-DD" in Asia/Jerusalem, both included. */
  dateFrom: string;
  dateTo: string;
  address: string | null;
  note: string | null;
  /** The windows she left ticked. Each is exactly durationMin long. */
  windows: BookingWindow[];
};

/** A made link. `token` is the code in the link (bookingRoute(token) in src/lib/app-routes.ts). */
export type CreatedBookingLink = { id: string; token: string };

/** A link in the list on the patient's page. */
export type BookingLinkSummary = {
  id: string;
  token: string;
  status: BookingLinkStatus;
  createdAt: string;
  dateFrom: string;
  dateTo: string;
  title: string;
  durationMin: number;
  /** The requested or booked time, when there is one. */
  appointment: (BookingWindow & { id: string }) | null;
};

/** A request waiting for Meredith (Home "N booking requests", the dashed block's box). */
export type BookingRequest = {
  appointmentId: string;
  linkId: string;
  token: string;
  patientId: string;
  patientCode: string;
  title: string;
  start: string;
  end: string;
  partnerId: string | null;
  address: string | null;
};

/** How a past request ended (M2-F2). approved = Meredith approved it · declined = Meredith declined it ·
 *  expired = nobody answered before its time began passed (the request lapsed). */
export type PastRequestOutcome = "approved" | "declined" | "expired";

/** A request that is no longer waiting: the inbox's Past section, newest decision first. Kept for
 *  booking.pastKeepDays days after `decidedAt`, then removed on their own. Tap = the patient's page. */
export type PastBookingRequest = {
  /** The history row's id (the appointment may be gone: Decline deletes it). */
  id: string;
  patientId: string;
  patientCode: string;
  title: string;
  /** The requested time. */
  start: string;
  end: string;
  outcome: PastRequestOutcome;
  /** When it was approved / declined, or (expired) when the requested time ended. */
  decidedAt: string;
};

/** The link of a booked appointment, with what the student wrote for the patient on it. */
export type AppointmentLink = { token: string; address: string | null; note: string | null };

/** What Approve / Decline hand back, so the main's device can write the WhatsApp message. */
export type BookingDecision = {
  patientId: string;
  start: string;
  end: string;
  address: string | null;
  /** The link's code: both replies carry the link (Approve: the appointment's page; Decline: pick again). */
  token: string;
};

// ---------------------------------------------------------------------------
// The PUBLIC page (no login). Never a patient name or phone. The procedure and code: only once confirmed.
// ---------------------------------------------------------------------------

/** What the patient's page shows. */
export type PublicBooking = {
  /** The student's color palette: the page is drawn in it. null = the default. */
  palette?: string | null;
} & (
  | {
      state: "choose";
      ownerName: string;
      durationMin: number;
      address: string | null;
      note: string | null;
      /** Offered windows still free, soonest first. */
      windows: BookingWindow[];
    }
  | { state: "waiting"; ownerName: string; durationMin: number; address: string | null; note: string | null; appointment: BookingWindow }
  | {
      state: "confirmed";
      ownerName: string;
      durationMin: number;
      address: string | null;
      note: string | null;
      appointment: BookingWindow;
      procedure: string | null;
      patientCode: string | null;
    }
  /** Cancelled, replaced, expired, a wrong code, or a past appointment: all look the same. */
  | { state: "inactive"; ownerName: string | null }
);

/** The patient's Request. "taken" = someone else got that window first (show the windows again). */
export type PublicRequestResult =
  | { ok: true }
  | { ok: false; reason: "taken" | "inactive" | "too_many_tries" | "not_human" | "error" };
