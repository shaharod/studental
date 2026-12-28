/**
 * Account events in the audit log (L4; migration 29). Server only: uses the admin client,
 * because a failed login has no logged-in user yet.
 *
 *   auditEvent("password_change", { userId })            — any account event
 *   auditEvent("login_failed", { email, extra: { step: "password" } })
 *   const { newDevice } = await auditLogin(userId)       — after a successful password login
 *
 * Adds the visitor's IP, a hash of this browser's id and a short browser description by
 * itself. The browser id lives in an httpOnly cookie that only auditLogin and the "sign_up"
 * event create (both run in login/sign-up actions, which redirect anyway: never in the proxy).
 *
 * A failed audit write never blocks the person (it is reported in the server log).
 */
import "server-only";
import { createHash, randomUUID } from "node:crypto";
import { cookies, headers } from "next/headers";
import { appConfig } from "@/config/app.config";
import { type AuditEvent, type AuditExtra, auditMetadata, isDeviceId } from "@/lib/audit/meta";
import { createAdminClient } from "@/server/admin/supabase-admin";
import { clientIp } from "@/server/auth/lockout";

/** This browser's id; creates the cookie when `create` and there is none. */
async function deviceId(create: boolean): Promise<string | null> {
  const { deviceCookie, deviceCookieDays } = appConfig.audit;
  const jar = await cookies();
  const current = jar.get(deviceCookie)?.value;
  if (isDeviceId(current)) return current;
  if (!create) return null;
  const id = randomUUID();
  jar.set(deviceCookie, id, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: deviceCookieDays * 24 * 60 * 60,
  });
  return id;
}

async function record(
  action: AuditEvent,
  opts: { userId?: string | null; email?: string | null; extra?: AuditExtra },
  createDevice: boolean,
): Promise<{ new_device: boolean | null } | null> {
  try {
    const metadata = auditMetadata({
      ip: await clientIp(),
      deviceId: await deviceId(createDevice),
      userAgent: (await headers()).get("user-agent"),
      email: opts.email,
      extra: opts.extra,
      userAgentMaxLength: appConfig.audit.userAgentMaxLength,
    });
    const { data, error } = await createAdminClient().rpc("audit_auth_event", {
      p_action: action,
      p_user_id: opts.userId ?? null,
      p_metadata: metadata,
    });
    if (error) throw new Error(error.message);
    return data as { new_device: boolean | null };
  } catch (e) {
    console.error(`audit ${action} failed:`, e instanceof Error ? e.message : e);
    return null;
  }
}

/**
 * Revision 4 step 2: this browser's id as a hash, for "this browser passed the login code".
 * Same cookie as the audit log's device id (httpOnly, made here when missing and `create`).
 */
export async function browserIdHash(create: boolean): Promise<string | null> {
  const id = await deviceId(create);
  return id ? createHash("sha256").update(`login-trust:${id}`).digest("hex") : null;
}

/** Records one account event. Give userId when the person is known, email only when not. */
export async function auditEvent(
  action: AuditEvent,
  opts: { userId?: string | null; email?: string | null; extra?: AuditExtra } = {},
): Promise<void> {
  await record(action, opts, action === "sign_up");
}

/**
 * Records a successful (password) login. newDevice is true only when this person logged in
 * before, but never from this browser: then a "new login" email makes sense. Their very first
 * login is never "new".
 */
export async function auditLogin(userId: string, extra?: AuditExtra): Promise<{ newDevice: boolean }> {
  const result = await record("login", { userId, extra }, true);
  return { newDevice: result?.new_device === true };
}
