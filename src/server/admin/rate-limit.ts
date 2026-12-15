/**
 * Limits on repeated tries (M2-F): one count per try, kept in the database
 * (public_booking_rate_hit, migration 17; limits from config rateLimit.booking, mirrored to
 * app_settings). Needs the admin client: the function is for the service role only.
 *
 * Gets only a keyed hash of the visitor's address (src/lib/security/client-ip.ts), never the address.
 */
import "server-only";
import { createAdminClient } from "./supabase-admin";

/** Counts one try for this visitor. True = allowed, false = too many tries lately. Throws on a database error. */
export async function publicBookingRateHit(ipHash: string): Promise<boolean> {
  const { data, error } = await createAdminClient().rpc("public_booking_rate_hit", { p_ip_hash: ipHash });
  if (error) throw new Error(`public_booking_rate_hit failed: ${error.message}`);
  return data === true;
}
