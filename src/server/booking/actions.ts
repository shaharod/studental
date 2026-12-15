"use server";
/**
 * Booking links (M2-F), Meredith's side: server actions the app calls as the logged-in user.
 *
 * CONTRACT (docs/booking-contract.md): the names, inputs and outputs below are fixed.
 * booking-db replaces each stand-in body with the real database call; screens can use them
 * already. A stand-in returns made-up data, marked STAND-IN, so screens can be built and looked at.
 *
 * PRIVACY: never a patient name or phone. Patients are ids and codes.
 */
import type { ActionResult } from "@/lib/calendar/types";
import type {
  BookingDecision,
  BookingLinkSummary,
  BookingRequest,
  BookingWindow,
  CreateBookingLinkInput,
  CreatedBookingLink,
} from "@/lib/booking/types";

// STAND-IN helpers (removed by booking-db).
const STANDIN_TOKEN = "standin-token-not-real";
function standinWindows(): BookingWindow[] {
  return [
    { start: "2026-12-20T08:00:00+02:00", end: "2026-12-20T11:00:00+02:00" },
    { start: "2026-12-20T11:00:00+02:00", end: "2026-12-20T14:00:00+02:00" },
    { start: "2026-12-22T09:00:00+02:00", end: "2026-12-22T12:00:00+02:00" },
  ];
}

/**
 * The windows Meredith may offer: her open slots (with a partner: the times we are both open and
 * visible to each other) between the dates, minus her appointments, cut back-to-back into
 * windows of exactly durationMin from the start of each slot; leftovers dropped; none starting
 * sooner than booking.minNoticeHours. Soonest first.
 */
export async function fetchWindowCandidates(input: {
  durationMin: number;
  dateFrom: string;
  dateTo: string;
  partnerId: string | null;
}): Promise<ActionResult<BookingWindow[]>> {
  void input;
  return { ok: true, data: standinWindows() }; // STAND-IN
}

/** Makes a link (and turns off this patient's earlier open link). */
export async function createBookingLink(input: CreateBookingLinkInput): Promise<ActionResult<CreatedBookingLink>> {
  void input;
  return { ok: true, data: { id: "standin-link", token: STANDIN_TOKEN } }; // STAND-IN
}

/** Meredith cancels a link (the trash can). A waiting request on it is declined; a booked
 *  appointment is NOT cancelled by this (she cancels appointments on the calendar). */
export async function cancelBookingLink(linkId: string): Promise<ActionResult> {
  void linkId;
  return { ok: true, data: null }; // STAND-IN
}

/** A patient's links, newest first (the list on the patient's page). */
export async function listBookingLinks(patientId: string): Promise<ActionResult<BookingLinkSummary[]>> {
  void patientId;
  return {
    ok: true,
    data: [
      {
        id: "standin-link",
        token: STANDIN_TOKEN,
        status: "requested",
        createdAt: "2026-12-16T10:00:00+02:00",
        dateFrom: "2026-12-20",
        dateTo: "2026-12-31",
        title: "Filling",
        durationMin: 180,
        appointment: { id: "standin-appt", ...standinWindows()[0] },
      },
    ],
  }; // STAND-IN
}

/** Requests waiting for my approval (I am the main), soonest first. Lapsed ones (time passed) left out. */
export async function listBookingRequests(): Promise<ActionResult<BookingRequest[]>> {
  return {
    ok: true,
    data: [
      {
        appointmentId: "standin-appt",
        linkId: "standin-link",
        token: STANDIN_TOKEN,
        patientId: "standin-patient",
        patientCode: "P-STND",
        title: "Filling",
        partnerId: null,
        address: "Hadassah Ein Kerem, floor 2",
        ...standinWindows()[0],
      },
    ],
  }; // STAND-IN
}

/** Approve: the waiting appointment becomes a normal one; the link becomes "booked". */
export async function approveBookingRequest(appointmentId: string): Promise<ActionResult<BookingDecision>> {
  void appointmentId;
  return {
    ok: true,
    data: { patientId: "standin-patient", ...standinWindows()[0], address: "Hadassah Ein Kerem, floor 2", token: STANDIN_TOKEN },
  }; // STAND-IN
}

/** Decline: the waiting appointment is removed (the time is free again); the link is "open" again. */
export async function declineBookingRequest(appointmentId: string): Promise<ActionResult<BookingDecision>> {
  void appointmentId;
  return {
    ok: true,
    data: { patientId: "standin-patient", ...standinWindows()[0], address: null, token: STANDIN_TOKEN },
  }; // STAND-IN
}

/** Addresses I used on earlier links, most recent first (at most booking.savedAddressesMax). */
export async function listSavedAddresses(): Promise<ActionResult<string[]>> {
  return { ok: true, data: ["Hadassah Ein Kerem, floor 2", "Mount Scopus clinic, room 4"] }; // STAND-IN
}
