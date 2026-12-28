"use server";
/**
 * Device keys (Revision 4): server actions. Each one calls one database function from migration 31,
 * which does the real checks (whose device, which key version, how many).
 *
 * PRIVACY: these only ever receive PUBLIC keys and WRAPPED (locked) data keys / locked details.
 * The server can't open any of them.
 */
import { after } from "next/server";
import { appConfig } from "@/config/app.config";
import { APP_ROUTES } from "@/lib/app-routes";
import { ROUTES } from "@/lib/auth/routes";
import type { ActionResult } from "@/lib/calendar/types";
import { KEY_CHANGED_ERROR, type DeviceRequest, type MyDevice, type PublicKeyText, type ThisDeviceState, type WrappedKey } from "@/lib/devices/types";
import { newDeviceEmail } from "@/lib/email/new-device";
import { z } from "@/lib/zod";
import { sendPushSoon } from "@/server/admin/push-send";
import { requireUser } from "@/server/auth/session";
import { siteOrigin } from "@/server/auth/origin";
import { sendEmail } from "@/server/email/send";
import { createSupabaseServerClient } from "@/server/supabase/server-client";

const { devices: cfg } = appConfig;

// Shapes (the database checks again; this keeps junk from reaching it).
const publicKey = z.string().regex(/^[A-Za-z0-9_-]{87}$/);
const wrapped = z
  .string()
  .max(cfg.wrappedMaxChars)
  .regex(/^w1\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/);
const locked = z
  .string()
  .max(appConfig.patients.lockedMaxChars)
  .regex(/^v1\.[A-Za-z0-9+/=]+\.[A-Za-z0-9+/=]+$/);
const name = z.string().trim().min(1).max(cfg.nameMaxLength);
const keyVersion = z.number().int().min(1);
/** keyProof() from device-crypto: 32 bytes, base64url. */
const proof = z.string().regex(/^[A-Za-z0-9_-]{43}$/);

const NO_PROOF = "This device can't do that.";

const FAILED = "Couldn't reach the server. Please try again.";
const BAD = "Something isn't right with this request. Please start again.";

type DbError = { code?: string; message?: string } | null;

/** The database's answer → words for the screen (codes only in the log, never keys). */
function errorText(where: string, error: NonNullable<DbError>): string {
  const code = error.code ?? "";
  const msg = error.message ?? "";
  if (code === "55000" && msg.includes("key changed")) return KEY_CHANGED_ERROR;
  if (code === "P0002") return msg.includes("request") ? "This request has expired. On the new device, open Add This Device again." : "That device isn't on your list any more.";
  if (code === "54000") {
    return msg.includes("devices")
      ? `You already have ${cfg.maxDevices} devices. Remove one you don't use first.`
      : "Too many devices are waiting to be added. Wait a few minutes and try again.";
  }
  if (code === "23505") return msg.includes("already added") ? "This device is already added." : "You already have a device. Approve this one from it.";
  if (code === "42501" && msg.includes("key proof")) return NO_PROOF;
  if (code === "42501" && msg.includes("removed")) return "This device was removed from your account.";
  if (code === "22023") {
    if (msg.includes("web address")) return "A device name can't contain a web address.";
    if (msg.includes("device name")) return `Please give the device a name (up to ${cfg.nameMaxLength} characters).`;
    return BAD;
  }
  if (code === "55000") return BAD;
  console.error(`${where} failed`, code, msg);
  return FAILED;
}

const fail = (where: string, error: NonNullable<DbError>) => ({ ok: false as const, error: errorText(where, error) });

/** What the server knows about the device with this public key (see ThisDeviceState). Also updates "last used". */
export async function getThisDevice(key: PublicKeyText): Promise<ActionResult<ThisDeviceState>> {
  if (!publicKey.safeParse(key).success) return { ok: false, error: BAD };
  await requireUser();
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.rpc("this_device", { p_public_key: key }).single<{
    kind: ThisDeviceState["kind"];
    device_id: string | null;
    key_version: number | null;
    wrapped: string | null;
  }>();
  if (error) return fail("this_device", error);
  if (data.kind === "known" && data.device_id && data.key_version && data.wrapped) {
    return { ok: true, data: { kind: "known", deviceId: data.device_id, keyVersion: data.key_version, wrapped: data.wrapped } };
  }
  if (data.kind === "known") return { ok: false, error: FAILED };
  return { ok: true, data: { kind: data.kind } as ThisDeviceState };
}

/** First device only (I have no devices): register this device with the data key it made and wrapped for itself (version 1). */
export async function registerFirstDevice(o: { publicKey: PublicKeyText; name: string; wrapped: WrappedKey; proof: string }): Promise<ActionResult<{ deviceId: string }>> {
  const p = z.object({ publicKey, name, wrapped, proof }).safeParse(o);
  if (!p.success) return { ok: false, error: BAD };
  await requireUser();
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.rpc("register_first_device", {
    p_public_key: p.data.publicKey,
    p_name: p.data.name,
    p_wrapped: p.data.wrapped,
    p_proof: p.data.proof,
  });
  if (error) return fail("register_first_device", error);
  return { ok: true, data: { deviceId: data as string } };
}

/** New device: ask to be added. Returns the request id (for the QR code) and when it expires. Replaces my earlier open request for the same key. */
export async function requestDeviceApproval(o: { publicKey: PublicKeyText; name: string }): Promise<ActionResult<{ requestId: string; expiresAt: string }>> {
  const p = z.object({ publicKey, name }).safeParse(o);
  if (!p.success) return { ok: false, error: BAD };
  await requireUser();
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .rpc("request_device_approval", { p_public_key: p.data.publicKey, p_name: p.data.name })
    .single<{ request_id: string; expires_at: string }>();
  if (error) return fail("request_device_approval", error);
  return { ok: true, data: { requestId: data.request_id, expiresAt: data.expires_at } };
}

/** Approving device: my open requests (to find one by short code, or to show what's waiting). */
export async function listDeviceRequests(): Promise<ActionResult<DeviceRequest[]>> {
  await requireUser();
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.rpc("my_device_requests");
  if (error) return fail("my_device_requests", error);
  const rows = (data ?? []) as { id: string; name: string; public_key: string; expires_at: string }[];
  return { ok: true, data: rows.map((r) => ({ id: r.id, name: r.name, publicKey: r.public_key, expiresAt: r.expires_at, codeSeal: null })) };
}

/**
 * Approving device: add the requesting device, with the data key wrapped for its public key (current version).
 * The server checks `publicKey` equals the request's key. Writes the "new device added" notice + push + email.
 */
export async function approveDevice(o: { requestId: string; publicKey: PublicKeyText; wrapped: WrappedKey; keyVersion: number; proof: string }): Promise<ActionResult> {
  const p = z.object({ requestId: z.uuid(), publicKey, wrapped, keyVersion, proof }).safeParse(o);
  if (!p.success) return { ok: false, error: BAD };
  const user = await requireUser();
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.rpc("approve_device", {
    p_request: p.data.requestId,
    p_public_key: p.data.publicKey,
    p_wrapped: p.data.wrapped,
    p_key_version: p.data.keyVersion,
    p_proof: p.data.proof,
  });
  if (error) return fail("approve_device", error);
  sendPushSoon();
  if (appConfig.email.newDeviceOn && user.email) {
    const { data: profile } = await supabase.from("profiles").select("first_name").eq("user_id", user.id).maybeSingle();
    const origin = await siteOrigin();
    const { calendar, i18n } = appConfig;
    const message = newDeviceEmail({
      firstName: (profile?.first_name as string | undefined) ?? "",
      when: new Date(),
      device: data as string,
      timeZone: calendar.timeZone,
      formatLocale: i18n.formatLocale[i18n.defaultLocale],
      devicesUrl: `${origin}${APP_ROUTES.accountDevices}`,
      forgotUrl: `${origin}${ROUTES.forgotPassword}`,
    });
    after(() => sendEmail({ to: user.email, ...message }));
  }
  return { ok: true, data: null };
}

/** My devices, for the device list. */
export async function listMyDevices(): Promise<ActionResult<MyDevice[]>> {
  await requireUser();
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("user_devices")
    .select("id, name, public_key, created_at, last_seen_at")
    .order("created_at", { ascending: true });
  if (error) return fail("list devices", error);
  return {
    ok: true,
    data: (data ?? []).map((r) => ({
      id: r.id as string,
      name: r.name as string,
      publicKey: r.public_key as string,
      addedAt: r.created_at as string,
      lastSeenAt: r.last_seen_at as string,
    })),
  };
}

/** Rename one of my devices. */
export async function renameDevice(o: { deviceId: string; name: string }): Promise<ActionResult> {
  const p = z.object({ deviceId: z.uuid(), name }).safeParse(o);
  if (!p.success) return { ok: false, error: `Please give the device a name (up to ${cfg.nameMaxLength} characters).` };
  await requireUser();
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.rpc("rename_device", { p_device: p.data.deviceId, p_name: p.data.name });
  if (error) return fail("rename_device", error);
  return { ok: true, data: null };
}

/**
 * Remove a (lost) device and change the data key, all at once: the new version's wrapped key for EVERY remaining
 * device and ALL my patients' details re-locked with the new key. Refused if the version moved on or a device/row is missing.
 */
export async function removeDeviceAndRotate(o: {
  deviceId: string;
  newKeyVersion: number;
  wrapped: { deviceId: string; wrapped: WrappedKey }[];
  details: { patientId: string; locked: string }[];
  /** keyProof of the CURRENT data key and version (this device holds it). */
  proof: string;
  /** keyProof of the NEW data key and newKeyVersion. */
  newProof: string;
}): Promise<ActionResult> {
  const p = z
    .object({
      deviceId: z.uuid(),
      newKeyVersion: keyVersion,
      wrapped: z.array(z.object({ deviceId: z.uuid(), wrapped })).max(cfg.maxDevices),
      // No count limit here: the database requires exactly my rows.
      details: z.array(z.object({ patientId: z.uuid(), locked })),
      proof,
      newProof: proof,
    })
    .safeParse(o);
  if (!p.success) return { ok: false, error: BAD };
  await requireUser();
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.rpc("remove_device_and_rotate", {
    p_device: p.data.deviceId,
    p_new_version: p.data.newKeyVersion,
    p_wrapped: p.data.wrapped,
    p_details: p.data.details,
    p_proof: p.data.proof,
    p_new_proof: p.data.newProof,
  });
  if (error?.code === "55000" && !error.message.includes("key changed")) {
    // A device or a patient was added meanwhile: the set no longer matches. Same answer: start again.
    return { ok: false, error: KEY_CHANGED_ERROR };
  }
  if (error) return fail("remove_device_and_rotate", error);
  return { ok: true, data: null };
}

/** This device leaves (Log Out & Forget This Device): removes its own row, no key change. Needs the key proof
 *  (a password alone must not be able to "forget" my real devices). The LAST device leaving also removes the
 *  locked details on the server (nobody can open them any more). */
export async function forgetThisDevice(key: PublicKeyText, keyProof: string): Promise<ActionResult> {
  if (!publicKey.safeParse(key).success || !proof.safeParse(keyProof).success) return { ok: false, error: BAD };
  await requireUser();
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.rpc("forget_this_device", { p_public_key: key, p_proof: keyProof });
  if (error) return fail("forget_this_device", error);
  return { ok: true, data: null };
}

/** Second-device banner (step 3): show it? (exactly one device, not "never", not snoozed until tomorrow). STAND-IN. */
export async function getDeviceNudge(): Promise<ActionResult<{ show: boolean }>> {
  await requireUser();
  return { ok: true, data: { show: false } };
}

/** Second-device banner: "later" = hide until the next calendar day, "never" = hide for good (saved on the account). STAND-IN. */
export async function setDeviceNudge(choice: "later" | "never"): Promise<ActionResult> {
  if (choice !== "later" && choice !== "never") return { ok: false, error: BAD };
  await requireUser();
  return { ok: true, data: null };
}
