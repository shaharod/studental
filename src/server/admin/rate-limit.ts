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

export type EmailPurpose = "signup" | "reset";

/**
 * L6 M2: counts one email about to be sent for this visitor AND this email address (email_rate_hit,
 * migrations 30 + 44; limits from config rateLimit.email). Sign-up and Forgot Password are counted
 * apart per address (perEmailMax / resetPerEmailMax). Both arrive as keyed hashes.
 * True = allowed, false = too many lately. Throws on a database error.
 */
export async function emailRateHit(ipHash: string | null, emailHash: string, purpose: EmailPurpose): Promise<boolean> {
  const { data, error } = await createAdminClient().rpc("email_rate_hit", { p_ip_hash: ipHash, p_email_hash: emailHash, p_purpose: purpose });
  if (error) throw new Error(`email_rate_hit failed: ${error.message}`);
  return data === true;
}

/** True when an account (confirmed or not) has this email (account_exists, migration 44). Throws on a database error. */
export async function accountExists(email: string): Promise<boolean> {
  const { data, error } = await createAdminClient().rpc("account_exists", { p_email: email });
  if (error) throw new Error(`account_exists failed: ${error.message}`);
  return data === true;
}
