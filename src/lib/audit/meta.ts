/**
 * What goes with an audit row (L4): plain, testable helpers. The server part that talks to the
 * database is src/server/admin/audit.ts.
 *
 * Never put a name, an email, a phone or patient data in audit metadata: emails are hashed the
 * same way the database hashes them for login attempts (sha-256 of the lower-cased email).
 */
import { createHash } from "node:crypto";

/** The account events the database accepts (public.audit_auth_event, migration 29). */
export const AUDIT_EVENTS = [
  "sign_up",
  "login",
  "login_failed",
  "logout_all",
  "password_change",
  "password_reset_request",
  "email_change",
  "export",
  "account_delete",
] as const;
export type AuditEvent = (typeof AUDIT_EVENTS)[number];

/** Extra details a caller may add (e.g. step: "totp", reason: "locked"). Plain values only. */
export type AuditExtra = Record<string, string | number | boolean | null>;

const sha256 = (s: string) => createHash("sha256").update(s).digest("hex");

/** Same as private.email_hash() in the database. */
export function emailHash(email: string): string {
  return sha256(email.trim().toLowerCase());
}

/** The browser id is random; only its hash is stored. */
export function deviceHash(deviceId: string): string {
  return sha256(deviceId);
}

/** A browser id from the cookie is used only if it looks like one we made. */
export function isDeviceId(v: unknown): v is string {
  return typeof v === "string" && /^[0-9a-f-]{36}$/.test(v);
}

/** Builds the metadata. The server's own fields win over the caller's extra fields. */
export function auditMetadata(input: {
  ip: string | null;
  deviceId: string | null;
  userAgent: string | null;
  email?: string | null;
  extra?: AuditExtra;
  userAgentMaxLength: number;
}): Record<string, string | number | boolean | null> {
  const meta: Record<string, string | number | boolean | null> = { ...input.extra };
  if (input.ip) meta.ip = input.ip;
  if (input.deviceId) meta.device = deviceHash(input.deviceId);
  if (input.userAgent) meta.ua = input.userAgent.slice(0, input.userAgentMaxLength);
  if (input.email) meta.email_hash = emailHash(input.email);
  return meta;
}
