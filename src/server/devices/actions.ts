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
import { KEY_CHANGED_ERROR, type DeviceKeyRow, type DeviceRequest, type MyDevice, type PublicKeyText, type ThisDeviceState, type WrappedKey } from "@/lib/devices/types";
import { newDeviceEmail } from "@/lib/email/new-device";
import { startOverCodeEmail, startOverEmail } from "@/lib/email/start-over";
import { makeLoginCode, maskEmail, parseLoginCode } from "@/lib/auth/login-code";
import { describeDevice } from "@/lib/email/new-login";
import { createAdminClient } from "@/server/admin/supabase-admin";
import { auditEvent } from "@/server/admin/audit";
import { clientIp, isLockedOut, recordAttempt } from "@/server/auth/lockout";
import { currentLoginSession } from "@/server/auth/full-login";
import { createHash, getRandomValues } from "node:crypto";
import { headers } from "next/headers";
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
/** Seals (step 3): a device secret's box ("s1.<iv>.<sealed>") and an HMAC tag (32 bytes, base64url). */
const box = z.string().max(cfg.wrappedMaxChars).regex(/^s1\.[A-Za-z0-9_-]{16}\.[A-Za-z0-9_-]+$/);
const tag = proof;

const NO_PROOF = "This device can't do that.";
const START_OVER_PASSKEY =
  "Your account has a passkey, so Start Over needs a login with it. Log out, then log in with your passkey (Face ID, fingerprint or phone PIN).";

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
  if (code === "42501" && msg.includes("passkey login")) return START_OVER_PASSKEY;
  if (code === "42501" && msg.includes("emailed code")) return "Enter the code we emailed you first.";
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
    secret_box: string | null;
    wrapped_tag: string | null;
  }>();
  if (error) return fail("this_device", error);
  if (data.kind === "known" && data.device_id && data.key_version && data.wrapped) {
    return {
      ok: true,
      data: { kind: "known", deviceId: data.device_id, keyVersion: data.key_version, wrapped: data.wrapped, secretBox: data.secret_box, tag: data.wrapped_tag },
    };
  }
  if (data.kind === "known") return { ok: false, error: FAILED };
  if (data.kind === "unknown") return data.key_version ? { ok: true, data: { kind: "unknown", keyVersion: data.key_version } } : { ok: false, error: FAILED };
  return { ok: true, data: { kind: data.kind } as ThisDeviceState };
}

/** First device only (I have no devices): register this device with the data key it made and wrapped for itself (version 1). */
export async function registerFirstDevice(o: { publicKey: PublicKeyText; name: string; wrapped: WrappedKey; proof: string; box: string; tag: string }): Promise<ActionResult<{ deviceId: string }>> {
  const p = z.object({ publicKey, name, wrapped, proof, box, tag }).safeParse(o);
  if (!p.success) return { ok: false, error: BAD };
  await requireUser();
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.rpc("register_first_device", {
    p_public_key: p.data.publicKey,
    p_name: p.data.name,
    p_wrapped: p.data.wrapped,
    p_proof: p.data.proof,
    p_box: p.data.box,
    p_tag: p.data.tag,
  });
  if (error) return fail("register_first_device", error);
  return { ok: true, data: { deviceId: data as string } };
}

/** New device: ask to be added. Returns the request id (for the QR code) and when it expires. Replaces my earlier open request for the same key. */
export async function requestDeviceApproval(o: { publicKey: PublicKeyText; name: string; codeSeal: string }): Promise<ActionResult<{ requestId: string; expiresAt: string }>> {
  const p = z.object({ publicKey, name, codeSeal: tag }).safeParse(o);
  if (!p.success) return { ok: false, error: BAD };
  await requireUser();
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .rpc("request_device_approval", { p_public_key: p.data.publicKey, p_name: p.data.name, p_code_seal: p.data.codeSeal })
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
  const rows = (data ?? []) as { id: string; name: string; public_key: string; expires_at: string; code_seal: string | null }[];
  return { ok: true, data: rows.map((r) => ({ id: r.id, name: r.name, publicKey: r.public_key, expiresAt: r.expires_at, codeSeal: r.code_seal })) };
}

/**
 * Approving device: add the requesting device, with the data key wrapped for its public key (current version).
 * The server checks `publicKey` equals the request's key. Writes the "new device added" notice + push + email.
 */
export async function approveDevice(o: { requestId: string; publicKey: PublicKeyText; wrapped: WrappedKey; keyVersion: number; proof: string; box: string; tag: string }): Promise<ActionResult> {
  const p = z.object({ requestId: z.uuid(), publicKey, wrapped, keyVersion, proof, box, tag }).safeParse(o);
  if (!p.success) return { ok: false, error: BAD };
  const user = await requireUser();
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.rpc("approve_device", {
    p_request: p.data.requestId,
    p_public_key: p.data.publicKey,
    p_wrapped: p.data.wrapped,
    p_key_version: p.data.keyVersion,
    p_proof: p.data.proof,
    p_box: p.data.box,
    p_tag: p.data.tag,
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
  /** The device I chose to remove; null when only unknown devices go. */
  deviceId: string | null;
  /** Devices whose seal didn't open (not added by my devices): removed in the same step. */
  unknown: string[];
  newKeyVersion: number;
  wrapped: { deviceId: string; wrapped: WrappedKey; box: string; tag: string }[];
  details: { patientId: string; locked: string }[];
  /** keyProof of the CURRENT data key and version (this device holds it). */
  proof: string;
  /** keyProof of the NEW data key and newKeyVersion. */
  newProof: string;
}): Promise<ActionResult> {
  const p = z
    .object({
      deviceId: z.uuid().nullable(),
      unknown: z.array(z.uuid()).max(cfg.maxDevices),
      newKeyVersion: keyVersion,
      wrapped: z.array(z.object({ deviceId: z.uuid(), wrapped, box, tag })).max(cfg.maxDevices),
      // No count limit here: the database requires exactly my rows.
      details: z.array(z.object({ patientId: z.uuid(), locked })),
      proof,
      newProof: proof,
    })
    .safeParse(o);
  if (!p.success || (p.data.deviceId === null && p.data.unknown.length === 0)) return { ok: false, error: BAD };
  await requireUser();
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.rpc("remove_device_and_rotate", {
    p_device: p.data.deviceId,
    p_unknown: p.data.unknown,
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

/** The key engine's view of my devices: public keys + seals (to check them, and to wrap a new key). */
export async function listDeviceKeys(): Promise<ActionResult<DeviceKeyRow[]>> {
  await requireUser();
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.rpc("my_device_keys");
  if (error) return fail("my_device_keys", error);
  const rows = (data ?? []) as { id: string; public_key: string; key_version: number; wrapped_key: string; secret_box: string | null; wrapped_tag: string | null }[];
  return {
    ok: true,
    data: rows.map((r) => ({ id: r.id, publicKey: r.public_key, keyVersion: r.key_version, wrapped: r.wrapped_key, secretBox: r.secret_box, tag: r.wrapped_tag })),
  };
}

/** Seal my devices from before step 3 (no box yet): exactly those, all at once. */
export async function sealDevices(o: { keyVersion: number; rows: { deviceId: string; box: string; tag: string }[]; proof: string }): Promise<ActionResult> {
  const p = z.object({ keyVersion, rows: z.array(z.object({ deviceId: z.uuid(), box, tag })).max(cfg.maxDevices), proof }).safeParse(o);
  if (!p.success) return { ok: false, error: BAD };
  await requireUser();
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.rpc("seal_devices", { p_rows: p.data.rows, p_key_version: p.data.keyVersion, p_proof: p.data.proof });
  if (error?.code === "55000" && !error.message.includes("key changed")) return { ok: false, error: KEY_CHANGED_ERROR };
  if (error) return fail("seal_devices", error);
  return { ok: true, data: null };
}

/** A newly approved device: its own long secret instead of the one-time one it was approved with. */
export async function finishDeviceSetup(o: { publicKey: PublicKeyText; keyVersion: number; box: string; tag: string; proof: string }): Promise<ActionResult> {
  const p = z.object({ publicKey, keyVersion, box, tag, proof }).safeParse(o);
  if (!p.success) return { ok: false, error: BAD };
  await requireUser();
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.rpc("finish_device_setup", {
    p_public_key: p.data.publicKey,
    p_key_version: p.data.keyVersion,
    p_box: p.data.box,
    p_tag: p.data.tag,
    p_proof: p.data.proof,
  });
  if (error) return fail("finish_device_setup", error);
  return { ok: true, data: null };
}

/**
 * Start Over (every device I had is lost): this device becomes my only device with a new data key (version
 * newKeyVersion = current + 1). Names saved before are deleted; other devices are removed and logged out. Emails me.
 */
export async function startOverDevice(o: {
  publicKey: PublicKeyText;
  name: string;
  newKeyVersion: number;
  wrapped: WrappedKey;
  proof: string;
  box: string;
  tag: string;
  /** The emailed Start Over code (accounts without a passkey). */
  code?: string;
}): Promise<ActionResult<{ deviceId: string }>> {
  const p = z.object({ publicKey, name, newKeyVersion: keyVersion, wrapped, proof, box, tag, code: z.string().max(20).optional() }).safeParse(o);
  if (!p.success) return { ok: false, error: BAD };
  const user = await requireUser();
  const supabase = await createSupabaseServerClient();
  if (p.data.code !== undefined) {
    const checked = await checkStartOverCode(supabase, p.data.code);
    if (checked) return { ok: false, error: checked };
  }
  const { data, error } = await supabase.rpc("start_over", {
    p_public_key: p.data.publicKey,
    p_name: p.data.name,
    p_new_version: p.data.newKeyVersion,
    p_wrapped: p.data.wrapped,
    p_proof: p.data.proof,
    p_box: p.data.box,
    p_tag: p.data.tag,
  });
  if (error) return fail("start_over", error);
  sendPushSoon(); // "Your account started over on …" reaches my old phones too
  if (appConfig.email.newDeviceOn && user.email) {
    const { data: profile } = await supabase.from("profiles").select("first_name").eq("user_id", user.id).maybeSingle();
    const origin = await siteOrigin();
    const { calendar, i18n } = appConfig;
    const message = startOverEmail({
      firstName: (profile?.first_name as string | undefined) ?? "",
      when: new Date(),
      device: p.data.name,
      timeZone: calendar.timeZone,
      formatLocale: i18n.formatLocale[i18n.defaultLocale],
      forgotUrl: `${origin}${ROUTES.forgotPassword}`,
    });
    after(() => sendEmail({ to: user.email, ...message }));
  }
  return { ok: true, data: { deviceId: data as string } };
}

/** Second-device banner (step 3): show it? (exactly one device, not "never", not snoozed until tomorrow). */
export async function getDeviceNudge(): Promise<ActionResult<{ show: boolean }>> {
  await requireUser();
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.rpc("device_nudge");
  if (error) return fail("device_nudge", error);
  return { ok: true, data: { show: data === true } };
}

/** Second-device banner: "later" = hide until the next calendar day, "never" = hide for good (saved on the account). */
export async function setDeviceNudge(choice: "later" | "never"): Promise<ActionResult> {
  if (choice !== "later" && choice !== "never") return { ok: false, error: BAD };
  await requireUser();
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.rpc("set_device_nudge", { p_choice: choice });
  if (error) return fail("set_device_nudge", error);
  return { ok: true, data: null };
}

// ---------------------------------------------------------------------------
// Start Over: passkey or emailed code (user, 2026-12-28; migration 35)
// ---------------------------------------------------------------------------

type Supabase = Awaited<ReturnType<typeof createSupabaseServerClient>>;
const TOO_MANY_CODES = "Too many codes were sent in the last hour. Please try again later.";
export type StartOverStep = "ready" | "passkey" | "code";

function hashStartOverCode(sessionId: string, code: string): string {
  return createHash("sha256").update(`start-over-code:${sessionId}:${code}`).digest("hex");
}

/** Emails a new Start Over code for this login session. "wait" = one was sent a moment ago. */
async function sendStartOverCode(supabase: Supabase): Promise<"sent" | "wait" | "limit" | "failed"> {
  const s = await currentLoginSession(supabase);
  if (!s) return "failed";
  const { length, validMin, resendSec } = appConfig.auth.loginCode;
  const code = makeLoginCode(length, (a) => getRandomValues(a));
  const { data, error } = await createAdminClient().rpc("start_over_code_save", {
    p_session: s.sessionId,
    p_user: s.userId,
    p_code_hash: hashStartOverCode(s.sessionId, code),
    p_valid_min: validMin,
    p_resend_sec: resendSec,
  });
  if (error) {
    console.error("start_over_code_save failed", error.code);
    return "failed";
  }
  if (data === "wait" || data === "limit") return data;
  const message = startOverCodeEmail({
    firstName: s.firstName,
    code,
    validMin,
    device: describeDevice((await headers()).get("user-agent")),
    forgotUrl: `${await siteOrigin()}${ROUTES.forgotPassword}`,
  });
  return (await sendEmail({ to: s.email, ...message })) ? "sent" : "failed";
}

/** null = the code is right (start_over may run now); else the words for the screen. */
async function checkStartOverCode(supabase: Supabase, typed: string): Promise<string | null> {
  const { length, maxTries } = appConfig.auth.loginCode;
  const code = parseLoginCode(typed, length);
  if (!code) return `Enter the ${length}-digit code from the email.`;
  const s = await currentLoginSession(supabase);
  if (!s) return FAILED;
  // The same lockout as the login code (wrong guesses count across codes, sessions and resends).
  const ip = await clientIp();
  if (await isLockedOut(s.email, ip)) {
    await auditEvent("login_failed", { userId: s.userId, extra: { step: "start_over_code", reason: "locked" } });
    return "Too many failed attempts. Please wait a while and try again.";
  }
  const { data, error } = await createAdminClient().rpc("start_over_code_check", {
    p_session: s.sessionId,
    p_code_hash: hashStartOverCode(s.sessionId, code),
    p_max_tries: maxTries,
  });
  if (error) return FAILED;
  if (data === "ok" || data === "wrong" || data === "used_up") await recordAttempt(s.email, ip, "code", data === "ok");
  if (data !== "ok") await auditEvent("login_failed", { userId: s.userId, extra: { step: "start_over_code", reason: String(data) } });
  if (data === "ok") return null;
  if (data === "wrong") return "That code didn't work. Check the newest email and try again.";
  if (data === "used_up") return "Too many wrong codes. Send a new code and try again.";
  return "This code has expired. Send a new code.";
}

/**
 * Before Start Over: what this login still needs. "ready" (a passkey login, or the code was already right),
 * "passkey" (my account has a passkey: log in with it) or "code" (a code is emailed now; maskedEmail for the screen).
 */
export async function prepareStartOver(): Promise<ActionResult<{ step: StartOverStep; maskedEmail: string | null }>> {
  const user = await requireUser();
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.rpc("my_start_over_step");
  if (error) return fail("my_start_over_step", error);
  const step = data as StartOverStep;
  if (step !== "code") return { ok: true, data: { step, maskedEmail: null } };
  const sent = await sendStartOverCode(supabase); // "wait": this login's code was sent a moment ago (still works)
  if (sent === "limit") return { ok: false, error: TOO_MANY_CODES };
  if (sent === "failed") return { ok: false, error: "We couldn't send the email. Please try again in a minute." };
  return { ok: true, data: { step, maskedEmail: maskEmail(user.email ?? "") } };
}

/** "Send a New Code" on the Start Over screen. */
export async function resendStartOverCode(): Promise<ActionResult> {
  await requireUser();
  const sent = await sendStartOverCode(await createSupabaseServerClient());
  if (sent === "sent") return { ok: true, data: null };
  if (sent === "wait") return { ok: false, error: "A code was just sent. Please wait a moment before asking for another." };
  if (sent === "limit") return { ok: false, error: TOO_MANY_CODES };
  return { ok: false, error: "We couldn't send the email. Please try again in a minute." };
}
