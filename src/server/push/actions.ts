"use server";
/**
 * Push notifications (N1): turning them on and off for THIS device. The rules live in the database
 * (migration 22): each person sees and changes only their own devices. The sending itself is
 * server-only (src/server/admin/push-send.ts), started after the actions that create something for
 * the Inbox. No patient data here at all.
 */
import { z } from "@/lib/zod";
import { getT } from "@/lib/i18n/server";
import type { ActionResult } from "@/lib/calendar/types";
import { pushEndpointSchema } from "@/lib/push/endpoint";
import type { PushSubscriptionInput } from "@/lib/push/types";
import { requireUser } from "@/server/auth/session";
import { createSupabaseServerClient } from "@/server/supabase/server-client";


// Turning off / asking about a device takes any https address; only saving one must be at a push service (L6 L1).
const endpointSchema = z.url().startsWith("https://").max(2000);
const subSchema = z.object({
  endpoint: pushEndpointSchema,
  keys: z.object({ p256dh: z.string().min(1).max(200), auth: z.string().min(1).max(100) }),
});

async function db() {
  await requireUser();
  return createSupabaseServerClient();
}

/**
 * The server's public key for PushManager.subscribe({ applicationServerKey }).
 * null = push isn't set up on this server (no keys): the Notifications row says it isn't available.
 */
export async function pushPublicKey(): Promise<ActionResult<string | null>> {
  await requireUser();
  return { ok: true, data: process.env.VAPID_PUBLIC_KEY && process.env.VAPID_PRIVATE_KEY ? process.env.VAPID_PUBLIC_KEY : null };
}

/**
 * Turn notifications on for this device: save its subscription for the person logged in. Sending
 * the same endpoint again (app start, renewed subscription) is fine; an endpoint that belonged to
 * someone else on this device moves to me. Beyond push.maxDevicesPerUser the oldest is dropped.
 */
export async function subscribePush(sub: PushSubscriptionInput): Promise<ActionResult> {
  const parsed = subSchema.safeParse(sub);
  if (!parsed.success) return { ok: false, error: (await getT()).errors.badDetails };
  const supabase = await db();
  const { error } = await supabase.rpc("save_push_subscription", {
    p_endpoint: parsed.data.endpoint,
    p_p256dh: parsed.data.keys.p256dh,
    p_auth: parsed.data.keys.auth,
  });
  return error ? { ok: false, error: (await getT()).errors.pushFailed } : { ok: true, data: null };
}

/** Turn notifications off for this device (the toggle, or Log out). Unknown endpoints are fine. */
export async function unsubscribePush(endpoint: string): Promise<ActionResult> {
  const parsed = endpointSchema.safeParse(endpoint);
  if (!parsed.success) return { ok: false, error: (await getT()).errors.badDetails };
  const supabase = await db();
  const { error } = await supabase.rpc("delete_push_subscription", { p_endpoint: parsed.data });
  return error ? { ok: false, error: (await getT()).errors.pushFailed } : { ok: true, data: null };
}

/** Is this endpoint registered for me on the server? (The toggle shows On only when both agree.) */
export async function isPushSubscribed(endpoint: string): Promise<ActionResult<boolean>> {
  const parsed = endpointSchema.safeParse(endpoint);
  if (!parsed.success) return { ok: false, error: (await getT()).errors.badDetails };
  const supabase = await db();
  const { data, error } = await supabase.rpc("has_push_subscription", { p_endpoint: parsed.data });
  return error ? { ok: false, error: (await getT()).errors.pushFailed } : { ok: true, data: data === true };
}
