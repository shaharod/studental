"use server";
/**
 * Booking links (M2-F), the main's side: server actions the app calls as the logged-in user.
 * Every change goes through the database functions in migration 17
 * (supabase/migrations/20261216001700_booking_links.sql), which enforce all the rules;
 * here we only check the input's shape and translate errors.
 *
 * CONTRACT (docs/booking-contract.md): the names, inputs and outputs below are fixed.
 *
 * PRIVACY: never a patient name or phone. Patients are ids and codes.
 */
import { z } from "@/lib/zod";
import { appConfig } from "@/config/app.config";
import { getT } from "@/lib/i18n/server";
import { cutWindows, toZonedIso } from "@/lib/booking/windows";
import { friendlyError, type DbError } from "@/lib/calendar/errors";
import type { ActionResult } from "@/lib/calendar/types";
import type {
  AppointmentLink,
  BookingDecision,
  BookingLinkStatus,
  BookingLinkSummary,
  BookingRequest,
  BookingWindow,
  CreateBookingLinkInput,
  CreatedBookingLink,
} from "@/lib/booking/types";
import { requireUser } from "@/server/auth/session";
import { createSupabaseServerClient } from "@/server/supabase/server-client";

const MINUTE_MS = 60_000;

const id = z.uuid();
const isoTime = z.iso.datetime({ offset: true });
const isoDate = z.iso.date();
const windowShape = z.object({ start: isoTime, end: isoTime });

async function fail(error: DbError | null | undefined): Promise<{ ok: false; error: string }> {
  const { minDurationMin, maxDurationMin, titleMaxLength } = appConfig.appointment;
  return { ok: false, error: friendlyError(error ?? {}, { minDurationMin, maxDurationMin, titleMaxLength }, undefined, await getT()) };
}

/** A database time as ISO in the calendar's time zone (the same style the screens use). */
function local(ts: string): string {
  return toZonedIso(Date.parse(ts), appConfig.calendar.timeZone);
}

/**
 * The windows Meredith may offer: her open slots (with a partner: the times we are both open and
 * visible to each other) between the dates, minus her appointments (and the partner's), cut
 * back-to-back into windows of exactly durationMin from the start of each slot; leftovers
 * dropped; none starting sooner than booking.minNoticeHours. Soonest first.
 */
export async function fetchWindowCandidates(input: {
  durationMin: number;
  dateFrom: string;
  dateTo: string;
  partnerId: string | null;
}): Promise<ActionResult<BookingWindow[]>> {
  const parsed = z
    .object({ durationMin: z.number().int().positive(), dateFrom: isoDate, dateTo: isoDate, partnerId: id.nullable() })
    .safeParse(input);
  if (!parsed.success) return { ok: false, error: (await getT()).errors.badDetails };
  await requireUser();
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.rpc("booking_window_candidates", {
    p_date_from: input.dateFrom,
    p_date_to: input.dateTo,
    p_partner: input.partnerId,
  });
  if (error) return fail(error);
  const rows = data as { kind: "open" | "busy"; starts_at: string; ends_at: string }[];
  const ranges = (kind: string) => rows.filter((r) => r.kind === kind).map((r) => ({ start: r.starts_at, end: r.ends_at }));
  const earliest = new Date(Date.now() + appConfig.booking.minNoticeHours * 60 * MINUTE_MS).toISOString();
  return {
    ok: true,
    data: cutWindows({
      open: ranges("open"),
      busy: ranges("busy"),
      durationMin: input.durationMin,
      earliest,
      timeZone: appConfig.calendar.timeZone,
    }),
  };
}

/** Makes a link (and turns off this patient's earlier open link; a waiting request on it is removed). */
export async function createBookingLink(input: CreateBookingLinkInput): Promise<ActionResult<CreatedBookingLink>> {
  const parsed = z
    .object({
      patientId: id,
      title: z.string(),
      durationMin: z.number().int().positive(),
      partnerId: id.nullable(),
      courseId: id.nullable(),
      dateFrom: isoDate,
      dateTo: isoDate,
      address: z.string().nullable(),
      note: z.string().nullable(),
      windows: z.array(windowShape).max(appConfig.booking.maxWindows),
    })
    .safeParse(input);
  if (!parsed.success) return { ok: false, error: (await getT()).errors.badDetails };
  // Every window is exactly the link's length (the database also checks each one).
  if (input.windows.some((w) => Date.parse(w.end) - Date.parse(w.start) !== input.durationMin * MINUTE_MS)) {
    return { ok: false, error: (await getT()).errors.badDetails };
  }
  await requireUser();
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.rpc("create_booking_link", {
    p_patient_id: input.patientId,
    p_title: input.title,
    p_duration_min: input.durationMin,
    p_partner: input.partnerId,
    p_course_id: input.courseId,
    p_date_from: input.dateFrom,
    p_date_to: input.dateTo,
    p_address: input.address,
    p_note: input.note,
    p_starts: input.windows.map((w) => w.start),
  });
  if (error) return fail(error);
  const row = (data as { id: string; token: string }[])[0];
  return { ok: true, data: { id: row.id, token: row.token } };
}

/** Meredith cancels a link (the trash can). A waiting request on it is declined; a booked
 *  appointment is NOT cancelled by this (she cancels appointments on the calendar). */
export async function cancelBookingLink(linkId: string): Promise<ActionResult> {
  if (!id.safeParse(linkId).success) return { ok: false, error: (await getT()).errors.badDetails };
  await requireUser();
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.rpc("cancel_booking_link", { p_link_id: linkId });
  if (error) return fail(error);
  return { ok: true, data: null };
}

/** A patient's links, newest first (the list on the patient's page). */
export async function listBookingLinks(patientId: string): Promise<ActionResult<BookingLinkSummary[]>> {
  if (!id.safeParse(patientId).success) return { ok: false, error: (await getT()).errors.badDetails };
  await requireUser();
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.rpc("my_booking_links", { p_patient_id: patientId });
  if (error) return fail(error);
  type Row = {
    id: string;
    token: string;
    status: BookingLinkStatus;
    created_at: string;
    date_from: string;
    date_to: string;
    title: string;
    duration_min: number;
    appointment_id: string | null;
    starts_at: string | null;
    ends_at: string | null;
  };
  return {
    ok: true,
    data: (data as Row[]).map((r) => ({
      id: r.id,
      token: r.token,
      status: r.status,
      createdAt: local(r.created_at),
      dateFrom: r.date_from,
      dateTo: r.date_to,
      title: r.title,
      durationMin: r.duration_min,
      appointment:
        r.appointment_id && r.starts_at && r.ends_at
          ? { id: r.appointment_id, start: local(r.starts_at), end: local(r.ends_at) }
          : null,
    })),
  };
}

/** Requests waiting for my approval (I am the main), soonest first. Lapsed ones (time passed) left out. */
export async function listBookingRequests(): Promise<ActionResult<BookingRequest[]>> {
  await requireUser();
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.rpc("my_booking_requests");
  if (error) return fail(error);
  type Row = {
    appointment_id: string;
    link_id: string;
    token: string;
    patient_id: string;
    patient_code: string;
    title: string;
    starts_at: string;
    ends_at: string;
    partner_id: string | null;
    address: string | null;
  };
  return {
    ok: true,
    data: (data as Row[]).map((r) => ({
      appointmentId: r.appointment_id,
      linkId: r.link_id,
      token: r.token,
      patientId: r.patient_id,
      patientCode: r.patient_code,
      title: r.title,
      start: local(r.starts_at),
      end: local(r.ends_at),
      partnerId: r.partner_id,
      address: r.address,
    })),
  };
}

type DecisionRow = { patient_id: string; starts_at: string; ends_at: string; address: string | null; token: string };

async function decide(fn: "approve_booking_request" | "decline_booking_request", appointmentId: string) {
  if (!id.safeParse(appointmentId).success) return { ok: false as const, error: (await getT()).errors.badDetails };
  await requireUser();
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.rpc(fn, { p_appointment_id: appointmentId });
  if (error) return fail(error);
  const r = (data as DecisionRow[])[0];
  const decision: BookingDecision = {
    patientId: r.patient_id,
    start: local(r.starts_at),
    end: local(r.ends_at),
    address: r.address,
    token: r.token,
  };
  return { ok: true as const, data: decision };
}

/** Approve: the waiting appointment becomes a normal one; the link becomes "booked". */
export async function approveBookingRequest(appointmentId: string): Promise<ActionResult<BookingDecision>> {
  return decide("approve_booking_request", appointmentId);
}

/** Decline: the waiting appointment is removed (the time is free again); the link is "open" again. */
export async function declineBookingRequest(appointmentId: string): Promise<ActionResult<BookingDecision>> {
  return decide("decline_booking_request", appointmentId);
}

/** The patient's link for one of my coming appointments (made the first time it is asked for). */
export async function getAppointmentLink(appointmentId: string): Promise<ActionResult<AppointmentLink>> {
  if (!id.safeParse(appointmentId).success) return { ok: false, error: (await getT()).errors.badDetails };
  await requireUser();
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.rpc("appointment_link", { p_appointment_id: appointmentId });
  if (error) return fail(error);
  const { token, address, note } = (data as AppointmentLink[])[0];
  return { ok: true, data: { token, address, note } };
}

/** The address and note the patient sees on that link's page (null = none). */
export async function saveAppointmentLinkDetails(
  appointmentId: string,
  details: { address: string | null; note: string | null },
): Promise<ActionResult> {
  const parsed = z.object({ address: z.string().nullable(), note: z.string().nullable() }).safeParse(details);
  if (!parsed.success || !id.safeParse(appointmentId).success) return { ok: false, error: (await getT()).errors.badDetails };
  await requireUser();
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.rpc("set_appointment_link_details", {
    p_appointment_id: appointmentId,
    p_address: parsed.data.address,
    p_note: parsed.data.note,
  });
  if (error) return fail(error);
  return { ok: true, data: null };
}

/** Addresses I used on earlier links, most recent first (at most booking.savedAddressesMax). */
export async function listSavedAddresses(): Promise<ActionResult<string[]>> {
  await requireUser();
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.rpc("my_booking_addresses");
  if (error) return fail(error);
  return { ok: true, data: data as string[] };
}

