/**
 * Push notifications (N1), the device side: is this browser able to get notifications, and turning
 * them on and off here. The server keeps one row per device (src/server/push/actions.ts); this file
 * keeps the browser's subscription and that row in step.
 *
 * "On" means both: this browser has a subscription AND the server has it for the person logged in.
 * Nothing here ever sees patient data.
 */
import type { ActionResult } from "@/lib/calendar/types";
import type { PushSubscriptionInput } from "@/lib/push/types";
import { isPushSubscribed, pushPublicKey, subscribePush, unsubscribePush } from "@/server/push/actions";

/** What the Notifications row shows (checked in this order). */
export type NotificationState =
  | "ios-browser" // iPhone/iPad, not the installed app: push works only there
  | "unsupported" // this browser can't (or a dev build: no service worker)
  | "unavailable" // the server has no push keys
  | "blocked" // the person (or the device) said no
  | "off"
  | "on";

export type StateInput = {
  ios: boolean;
  standalone: boolean;
  /** service worker + PushManager + Notification exist, and this is a production build. */
  supported: boolean;
  hasKey: boolean;
  permission: NotificationPermission;
  /** This browser has a subscription that the server knows for me. */
  subscribed: boolean;
};

/**
 * Which state to show. iPhone-not-installed comes first: iOS Safari hides PushManager outside the
 * installed app, so "can't show notifications" would hide the useful note.
 */
export function notificationState(s: StateInput): NotificationState {
  if (s.ios && !s.standalone) return "ios-browser";
  if (!s.supported) return "unsupported";
  if (!s.hasKey) return "unavailable";
  if (s.permission === "denied") return "blocked";
  return s.subscribed && s.permission === "granted" ? "on" : "off";
}

/** Can this browser do push at all? (Only built apps register the service worker.) */
export function pushSupported(): boolean {
  return (
    process.env.NODE_ENV === "production" &&
    typeof window !== "undefined" &&
    "serviceWorker" in navigator &&
    "PushManager" in window &&
    "Notification" in window
  );
}

/** The server's public key (base64url text) as the bytes PushManager.subscribe wants. */
export function keyToBytes(base64url: string): Uint8Array<ArrayBuffer> {
  const padded = base64url.replace(/-/g, "+").replace(/_/g, "/") + "=".repeat((4 - (base64url.length % 4)) % 4);
  const raw = atob(padded);
  const bytes = new Uint8Array(new ArrayBuffer(raw.length));
  for (let i = 0; i < raw.length; i++) bytes[i] = raw.charCodeAt(i);
  return bytes;
}

/** What subscribePush needs, from a browser subscription (null if it lacks the keys). */
export function subscriptionInput(sub: PushSubscription): PushSubscriptionInput | null {
  const json = sub.toJSON();
  const { p256dh, auth } = json.keys ?? {};
  if (!json.endpoint || !p256dh || !auth) return null;
  return { endpoint: json.endpoint, keys: { p256dh, auth } };
}

/** This browser's subscription, or null (none, or push not possible here). */
export async function browserSubscription(): Promise<PushSubscription | null> {
  if (!pushSupported()) return null;
  try {
    const reg = await navigator.serviceWorker.getRegistration();
    return (await reg?.pushManager.getSubscription()) ?? null;
  } catch {
    return null;
  }
}

/** Everything the row needs to pick its state (asks the server for the key, unless the page already knows
 *  whether there is one, and for the subscription). */
export async function readState(ios: boolean, standalone: boolean, serverHasKey?: boolean): Promise<NotificationState> {
  const supported = pushSupported();
  const base = { ios, standalone, supported, hasKey: false, permission: "default" as NotificationPermission, subscribed: false };
  if ((ios && !standalone) || !supported) return notificationState(base);
  let hasKey = serverHasKey ?? false;
  if (serverHasKey === undefined) {
    const key = await pushPublicKey();
    hasKey = key.ok && key.data !== null;
  }
  const permission = Notification.permission;
  let subscribed = false;
  if (hasKey && permission === "granted") {
    const sub = await browserSubscription();
    if (sub) {
      const known = await isPushSubscribed(sub.endpoint);
      subscribed = known.ok && known.data;
    }
  }
  return notificationState({ ...base, hasKey, permission, subscribed });
}

export const TURN_ON_FAILED = "Couldn't turn on notifications. Please try again.";

/**
 * Turn notifications on here. Call it straight from the tap (iPhone asks for permission only then).
 * Returns the new state; `error` when something failed (the browser part is undone again).
 */
export async function turnOn(userId: string, ownerKey: string): Promise<{ state: NotificationState; error?: string }> {
  const permission = await Notification.requestPermission();
  if (permission === "denied") return { state: "blocked" };
  if (permission !== "granted") return { state: "off" }; // closed the question without answering
  const key = await pushPublicKey();
  if (!key.ok) return { state: "off", error: key.error };
  if (key.data === null) return { state: "unavailable" };
  let sub: PushSubscription;
  try {
    const reg = await navigator.serviceWorker.ready;
    sub =
      (await reg.pushManager.getSubscription()) ??
      (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyToBytes(key.data) }));
  } catch {
    return { state: "off", error: TURN_ON_FAILED };
  }
  const input = subscriptionInput(sub);
  const saved: ActionResult = input ? await subscribePush(input).catch(failed) : { ok: false, error: TURN_ON_FAILED };
  if (!saved.ok) {
    await sub.unsubscribe().catch(() => false);
    return { state: "off", error: saved.error };
  }
  rememberOwner(ownerKey, userId);
  return { state: "on" };
}

/**
 * Turn notifications off here: the server row first, then the browser's subscription.
 * Returns an error if the server couldn't be told (the browser part is still removed, so this
 * device gets nothing either way; the server drops the dead row on its next send).
 */
export async function turnOff(): Promise<ActionResult> {
  const sub = await browserSubscription();
  if (!sub) return { ok: true, data: null };
  const told = await unsubscribePush(sub.endpoint).catch(failed);
  await sub.unsubscribe().catch(() => false);
  return told;
}

/** Log out: turn push off on this device first. Never throws (logging out must always work). */
export async function turnOffOnLogout(): Promise<void> {
  try {
    await turnOff();
  } catch {
    // offline or the server is down: still log out
  }
}

/**
 * App start (in the app frame): if this browser has a subscription, is it the person logged in
 * now? Another person's → off (browser + server). Mine → tell the server again, quietly (keeps the
 * row right after the browser renewed the subscription).
 */
export async function checkOwner(userId: string, ownerKey: string): Promise<void> {
  try {
    if (Notification.permission !== "granted") return;
    const sub = await browserSubscription();
    if (!sub) return;
    const input = subscriptionInput(sub);
    if (readOwner(ownerKey) !== userId) {
      // The server row is the other person's, and I may delete only my own: saving the same
      // endpoint moves it to me first, then turning off deletes it.
      if (input) await subscribePush(input).catch(failed);
      await turnOff();
      forgetOwner(ownerKey);
      return;
    }
    if (input) await subscribePush(input);
  } catch {
    // offline or the server is down: try again on the next app start
  }
}

function failed(): ActionResult {
  return { ok: false, error: TURN_ON_FAILED };
}

function readOwner(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function rememberOwner(key: string, userId: string) {
  try {
    localStorage.setItem(key, userId);
  } catch {
    // storage blocked: the next app start turns it off again (safe side)
  }
}

function forgetOwner(key: string) {
  try {
    localStorage.removeItem(key);
  } catch {
    // nothing to do
  }
}
