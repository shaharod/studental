"use server";
/**
 * Push notifications (N1): turning them on and off for THIS device. The sending itself is server-only
 * (src/server/admin/push-send.ts), started after the actions that create something for the Inbox.
 *
 * STAND-INS until migration 22 is in: they only check the input and remember subscriptions in server
 * memory (lost on restart). The signatures stay the same afterwards.
 */
import { z } from "@/lib/zod";
import { appConfig } from "@/config/app.config";
import type { ActionResult } from "@/lib/calendar/types";
import type { PushSubscriptionInput } from "@/lib/push/types";
import { requireUser } from "@/server/auth/session";

const BAD_INPUT = "Please check the details and try again.";

const subSchema = z.object({
  endpoint: z.url().startsWith("https://").max(2000),
  keys: z.object({ p256dh: z.string().min(1).max(200), auth: z.string().min(1).max(100) }),
});

// Stand-in store (endpoint → user id). Replaced by the push_subscriptions table.
const standIn = new Map<string, string>();

/**
 * The server's public key for PushManager.subscribe({ applicationServerKey }).
 * null = push isn't set up on this server (no keys): the Notifications row says it isn't available.
 */
export async function pushPublicKey(): Promise<ActionResult<string | null>> {
  await requireUser();
  return { ok: true, data: process.env.VAPID_PUBLIC_KEY || null };
}

/**
 * Turn notifications on for this device: save its subscription for the person logged in. Sending
 * the same endpoint again (app start, renewed subscription) is fine; an endpoint that belonged to
 * someone else on this device moves to me. Beyond push.maxDevicesPerUser the oldest is dropped.
 */
export async function subscribePush(sub: PushSubscriptionInput): Promise<ActionResult> {
  const user = await requireUser();
  const parsed = subSchema.safeParse(sub);
  if (!parsed.success) return { ok: false, error: BAD_INPUT };
  standIn.set(parsed.data.endpoint, user.id);
  void appConfig.push.maxDevicesPerUser;
  return { ok: true, data: null };
}

/** Turn notifications off for this device (the toggle, or Log out). Unknown endpoints are fine. */
export async function unsubscribePush(endpoint: string): Promise<ActionResult> {
  const user = await requireUser();
  if (typeof endpoint !== "string" || endpoint.length > 2000) return { ok: false, error: BAD_INPUT };
  if (standIn.get(endpoint) === user.id) standIn.delete(endpoint);
  return { ok: true, data: null };
}

/** Is this endpoint registered for me on the server? (The toggle shows On only when both agree.) */
export async function isPushSubscribed(endpoint: string): Promise<ActionResult<boolean>> {
  const user = await requireUser();
  if (typeof endpoint !== "string" || endpoint.length > 2000) return { ok: false, error: BAD_INPUT };
  return { ok: true, data: standIn.get(endpoint) === user.id };
}
