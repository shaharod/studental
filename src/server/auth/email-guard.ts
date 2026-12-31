/**
 * L6 M2: a limit on the emails strangers can make the app send (Forgot Password, sign-up), so
 * nobody can use the app's Gmail to flood an inbox or get it suspended. Counted in the database
 * per visitor address and per email address, both as keyed hashes (never the address itself).
 */
import "server-only";
import { headers } from "next/headers";
import { clientIp, hashIp, ipHashKey } from "@/lib/security/client-ip";
import { emailRateHit, type EmailPurpose } from "@/server/admin/rate-limit";

let cachedKey: Buffer | null = null;
function key(): Buffer {
  const secret = process.env.SUPABASE_SECRET_KEY;
  if (!secret) throw new Error("SUPABASE_SECRET_KEY is not set");
  cachedKey ??= ipHashKey(secret);
  return cachedKey;
}

/** True = this email may be sent (and is counted). Fails closed: a database error = not sent. */
export async function emailSendAllowed(email: string, purpose: EmailPurpose): Promise<boolean> {
  try {
    const k = key();
    // Off Vercel (the Mac, the e2e tests) every request comes from this one computer: count only
    // the email address there, or the tests' many sign-ups would block each other.
    const ipHash = process.env.VERCEL === "1" ? hashIp(`ip:${clientIp(await headers())}`, k) : null;
    return await emailRateHit(ipHash, hashIp(`email:${email.trim().toLowerCase()}`, k), purpose);
  } catch (e) {
    console.error(`email guard: ${(e as Error).message}`);
    return false;
  }
}
