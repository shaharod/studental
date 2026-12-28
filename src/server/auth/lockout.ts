/**
 * Login lockout: checked before every password or emailed-code attempt.
 * Thresholds come from the central config; the counting happens in the database.
 */
import "server-only";
import { headers } from "next/headers";
import { appConfig } from "@/config/app.config";
import { createAdminClient } from "@/server/admin/supabase-admin";

export type AttemptKind = "password" | "code";

/** The visitor's IP address. Vercel puts the real one first in x-forwarded-for. */
export async function clientIp(): Promise<string | null> {
  const h = await headers();
  return h.get("x-forwarded-for")?.split(",")[0]?.trim() || h.get("x-real-ip") || null;
}

export async function isLockedOut(email: string, ip: string | null): Promise<boolean> {
  const { maxAttempts, maxAttemptsPerIp, windowMin, durationMin } = appConfig.auth.lockout;
  const { data, error } = await createAdminClient().rpc("auth_locked_until", {
    p_email: email,
    p_ip: ip,
    p_max_per_account: maxAttempts,
    p_max_per_ip: maxAttemptsPerIp,
    p_window_min: windowMin,
    p_duration_min: durationMin,
  });
  if (error) throw new Error(`lockout check failed: ${error.message}`); // fail closed
  return data !== null;
}

export async function recordAttempt(email: string, ip: string | null, kind: AttemptKind, success: boolean) {
  const { error } = await createAdminClient().rpc("auth_record_attempt", {
    p_email: email,
    p_ip: ip,
    p_kind: kind,
    p_success: success,
  });
  if (error) throw new Error(`recording login attempt failed: ${error.message}`);
}
