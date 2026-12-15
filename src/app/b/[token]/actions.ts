"use server";
/**
 * The patient's Request on the booking page. Anyone on the internet can call this, so every input
 * is checked here and again in the database. Order: the gate (limits on repeated tries, the human
 * check), then the request itself, which holds the time at once.
 */
import { refresh } from "next/cache";
import { headers } from "next/headers";
import { DateTime } from "luxon";
import { looksLikeToken } from "@/components/booking-public/format";
import { appConfig } from "@/config/app.config";
import type { PublicRequestResult } from "@/lib/booking/types";
import { requestPublicBooking } from "@/server/admin/booking";
import { guardPublicRequest } from "@/server/booking/guard";

export async function requestBookingAction(token: unknown, start: unknown, turnstileToken: unknown): Promise<PublicRequestResult> {
  if (!looksLikeToken(token, appConfig.booking.tokenBytes)) return { ok: false, reason: "inactive" };
  if (typeof start !== "string" || !DateTime.fromISO(start, { setZone: true }).isValid) return { ok: false, reason: "error" };
  const human = typeof turnstileToken === "string" && turnstileToken.length > 0 ? turnstileToken : null;

  const gate = await guardPublicRequest(await headers(), human);
  if (!gate.ok) return gate;

  let result: PublicRequestResult;
  try {
    result = await requestPublicBooking(token, start);
  } catch {
    return { ok: false, reason: "error" };
  }
  // Show the page's new state (waiting, the windows still free, or no longer active).
  refresh();
  return result;
}
