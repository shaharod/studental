/**
 * Booking links (M2-F), the PUBLIC side: the patient's page has no login, so it reaches the
 * database only through these two narrow calls, made with the admin client (service role).
 * The database functions (public_booking_page, public_request_booking, migration 17) may only
 * be called by the service role.
 *
 * CONTRACT (docs/booking-contract.md): names, inputs and outputs are fixed. They do NOT check
 * limits on repeated tries or the human check: the page's server action calls
 * guardPublicRequest (src/server/booking/guard.ts) first.
 *
 * PRIVACY: what comes back never holds a patient name or phone. The procedure and the patient's code come
 * only with a confirmed appointment (user, 2027-01-01).
 */
import "server-only";
import { cache } from "react";
import { z } from "@/lib/zod";
import { appConfig } from "@/config/app.config";
import { toZonedIso } from "@/lib/booking/windows";
import type { BookingWindow, PublicBooking, PublicRequestResult } from "@/lib/booking/types";
import { sendPushSoon } from "@/server/admin/push-send";
import { createAdminClient } from "@/server/admin/supabase-admin";

/** A token as the database makes it: URL-safe base64 of booking.tokenBytes bytes, no padding. */
const tokenShape = z
  .string()
  .regex(/^[A-Za-z0-9_-]+$/)
  .max(appConfig.booking.tokenBytes * 2);

const INACTIVE: PublicBooking = { state: "inactive", ownerName: null };

function local(ts: string): string {
  return toZonedIso(Date.parse(ts), appConfig.calendar.timeZone);
}
function window(w: { start: string; end: string }): BookingWindow {
  return { start: local(w.start), end: local(w.end) };
}

/** (cache: the page and its status-bar color ask in the same load.) What the page at bookingRoute(token) shows. A wrong or old code = { state: "inactive" }. */
export const getPublicBooking = cache(async (token: string): Promise<PublicBooking> => {
  if (!tokenShape.safeParse(token).success) return INACTIVE;
  const { data, error } = await createAdminClient().rpc("public_booking_page", { p_token: token });
  if (error || !data) return INACTIVE;
  type Page = {
    state: "choose" | "waiting" | "confirmed" | "inactive";
    ownerName: string | null;
    palette?: string | null;
    durationMin?: number;
    address?: string | null;
    note?: string | null;
    windows?: { start: string; end: string }[];
    appointment?: { start: string; end: string };
    procedure?: string | null;
    patientCode?: string | null;
  };
  const p = data as Page;
  if (p.state === "inactive" || !p.ownerName || p.durationMin == null) {
    return { state: "inactive", ownerName: p.ownerName ?? null, palette: p.palette };
  }
  const common = { palette: p.palette, ownerName: p.ownerName, durationMin: p.durationMin, address: p.address ?? null, note: p.note ?? null };
  if (p.state === "choose") return { state: "choose", ...common, windows: (p.windows ?? []).map(window) };
  if (!p.appointment) return { state: "inactive", ownerName: p.ownerName, palette: p.palette };
  const appointment = window(p.appointment);
  if (p.state === "waiting") return { state: "waiting", ...common, appointment };
  return { state: "confirmed", ...common, appointment, procedure: p.procedure ?? null, patientCode: p.patientCode ?? null };
});

/** The patient requests one offered window (its start, ISO with offset). Holds the time at once. */
export async function requestPublicBooking(token: string, start: string): Promise<PublicRequestResult> {
  if (!tokenShape.safeParse(token).success) return { ok: false, reason: "inactive" };
  if (!z.iso.datetime({ offset: true }).safeParse(start).success) return { ok: false, reason: "error" };
  const { data, error } = await createAdminClient().rpc("public_request_booking", { p_token: token, p_start: start });
  if (error) return { ok: false, reason: "error" };
  if (data === "ok") {
    sendPushSoon(); // the owner's devices: "New booking request"
    return { ok: true };
  }
  if (data === "taken" || data === "inactive") return { ok: false, reason: data };
  return { ok: false, reason: "error" };
}
