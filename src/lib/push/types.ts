/**
 * Push notifications + app badge (N1): the shapes shared by the server, the service worker and the
 * screens. Rules (docs/n1-contract.md):
 *  - Notifications are turned on PER DEVICE (the permission belongs to the device). One device = one
 *    browser push subscription = one row on the server, tied to the person logged in there.
 *  - A notification NEVER has a patient name, phone or procedure: only what happened, when, and the
 *    partner's display name. Built only on the server (src/lib/push/text.ts), never from client input.
 *  - Tapping it opens the Inbox page on its box (`inboxRoute(box)`, M2-H).
 *  - `badge` = the Inbox's red count at send time (waiting booking requests + unseen schedule notices).
 */

/** What the browser's PushSubscription.toJSON() gives, as sent to subscribePush(). */
export type PushSubscriptionInput = {
  endpoint: string;
  keys: { p256dh: string; auth: string };
};

/** The JSON inside one push message (what the service worker receives in its "push" event). */
export type PushPayload = {
  title: string;
  body: string;
  /** Same-origin address to open on tap, e.g. "/?inbox=1". */
  url: string;
  /** The Inbox count for the app icon (0 = clear the badge). */
  badge: number;
  /** Same tag = the newer notification replaces the older one on the device. */
  tag: string;
};

/** Where a notification comes from (one per user action, never per slot). */
export type PushKind = "booking_request" | "schedule_notice";

/** Messages between the pages and the service worker about push (added to SW_MESSAGES). */
export const PUSH_SW_MESSAGES = {
  /** worker → pages: a push arrived ({ type, badge }); an open Inbox may refresh its count. */
  arrived: "studental-push-arrived",
} as const;

/** Route the service worker calls when the browser replaces a subscription ("pushsubscriptionchange"). */
export const PUSH_RENEW_PATH = "/api/push/renew";
