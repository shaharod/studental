/**
 * Push notifications (N1): sending what is waiting in the database's push queue.
 *
 * The queue is filled by database triggers (a new booking request, a new schedule notice), so this
 * only has to run soon after: `sendPushSoon()` schedules it with Next's `after()` (after the answer
 * has gone to the browser, so nothing gets slower). It is called at the end of every action that can
 * create something for the Inbox, and on every app page load (so a failed send is retried).
 *
 * One notification per queue row = one per user action. It carries the Inbox count for the badge.
 * Devices the push service says are gone (404 / 410) are removed. Failed rows wait for the next run
 * (at most push.maxTries times). Without the push keys in the environment this does nothing.
 *
 * Admin client: the queue and other people's devices are not readable by users.
 */
import "server-only";
import { after } from "next/server";
import webpush from "web-push";
import { appConfig } from "@/config/app.config";
import { formatLocaleOf, messagesFor } from "@/lib/i18n/server";
import type { Messages } from "@/lib/i18n/messages";
import { pickLocale } from "@/lib/i18n/negotiate";
import type { Locale } from "@/lib/i18n/types";
import { pushPayload, type PushItem } from "@/lib/push/text";
import type { Span } from "@/lib/schedule/types";
import { createAdminClient } from "@/server/admin/supabase-admin";

type Device = { endpoint: string; p256dh: string; auth: string };
type TakenRow = {
  queue_id: number;
  user_id: string;
  kind: "booking_request" | "schedule_notice";
  skip: boolean;
  starts_at: string | null;
  notice_kind: "change" | "approved" | "name_change" | "device_added" | "start_over" | null;
  actor_name: string | null;
  opened: Span[] | null;
  removed: Span[] | null;
  badge: number;
  devices: Device[];
  old_name: string | null;
  new_name: string | null;
  device_name: string | null;
};

function keys(): { publicKey: string; privateKey: string } | null {
  const publicKey = process.env.VAPID_PUBLIC_KEY;
  const privateKey = process.env.VAPID_PRIVATE_KEY;
  return publicKey && privateKey ? { publicKey, privateKey } : null;
}

export function pushConfigured(): boolean {
  return keys() !== null;
}

function toItem(r: TakenRow, yourPartner: string): PushItem | null {
  if (r.kind === "booking_request") {
    return r.starts_at ? { kind: "booking_request", sourceKey: String(r.queue_id), startsAt: r.starts_at, badge: r.badge } : null;
  }
  return {
    kind: "schedule_notice",
    sourceKey: String(r.queue_id),
    noticeKind: r.notice_kind ?? "change",
    // A partner with no first name yet: a neutral word, never an email.
    actorName: r.actor_name?.trim() || yourPartner,
    opened: r.opened ?? [],
    removed: r.removed ?? [],
    names: r.old_name !== null && r.new_name !== null ? { old: r.old_name, new: r.new_name } : null,
    deviceName: r.device_name,
    badge: r.badge,
  };
}

/** HTTP status from a web-push error (404 / 410 = the device is gone for good). */
function statusOf(e: unknown): number | null {
  return typeof e === "object" && e !== null && "statusCode" in e ? Number((e as { statusCode: unknown }).statusCode) : null;
}

/** Each recipient's language choice (null = not chosen: messagesFor falls back to the default). */
async function recipientLanguages(
  db: ReturnType<typeof createAdminClient>,
  userIds: string[],
): Promise<Map<string, { locale: string | null; addressAs: string | null }>> {
  const out = new Map<string, { locale: string | null; addressAs: string | null }>();
  const ids = [...new Set(userIds)];
  if (ids.length === 0) return out;
  const { data } = await db.from("profiles").select("user_id, locale, address_as").in("user_id", ids);
  for (const p of (data ?? []) as { user_id: string; locale: string | null; address_as: string | null }[]) {
    out.set(p.user_id, { locale: p.locale, addressAs: p.address_as });
  }
  return out;
}

let running: Promise<void> | null = null;

/** Send everything waiting (in batches of push.maxPerSend). One run at a time per server. */
export async function sendWaitingPush(): Promise<void> {
  const k = keys();
  if (!k) return;
  if (running) return running;
  running = (async () => {
    const { subject, ttlSec, maxPerSend, sendTimeoutMs } = appConfig.push;
    const db = createAdminClient();
    const options = {
      vapidDetails: { subject, publicKey: k.publicKey, privateKey: k.privateKey },
      TTL: ttlSec,
      timeout: sendTimeoutMs,
      urgency: "high" as const,
    };
    // Each notification is written in its RECIPIENT's language (profiles.locale / address_as).
    const textOptions = (t: Messages, locale: Locale) => ({
      timeZone: appConfig.calendar.timeZone,
      locale: formatLocaleOf(locale),
      now: new Date().toISOString(),
      maxGroups: appConfig.schedule.noticeTextMaxGroups,
      texts: t.notices,
    });
    // A few rounds at most per run; anything left goes next time.
    for (let round = 0; round < 5; round++) {
      const { data, error } = await db.rpc("push_take", { p_limit: maxPerSend });
      if (error || !data || (data as TakenRow[]).length === 0) return;
      const rows = data as TakenRow[];
      const langs = await recipientLanguages(db, rows.map((r) => r.user_id));
      const sent: number[] = [];
      const failed: number[] = [];
      const dead = new Set<string>();
      await Promise.all(
        rows.map(async (r) => {
          const lang = langs.get(r.user_id) ?? { locale: null, addressAs: null };
          const t = messagesFor(lang.locale, lang.addressAs);
          const item = r.skip ? null : toItem(r, t.errors.yourPartner);
          if (!item || r.devices.length === 0) {
            sent.push(r.queue_id);
            return;
          }
          const body = JSON.stringify(pushPayload(item, textOptions(t, pickLocale(lang.locale, null, appConfig.i18n.locales, appConfig.i18n.defaultLocale))));
          const results = await Promise.all(
            r.devices.map((d) =>
              webpush
                .sendNotification({ endpoint: d.endpoint, keys: { p256dh: d.p256dh, auth: d.auth } }, body, options)
                .then(() => "ok" as const)
                .catch((e: unknown) => {
                  const s = statusOf(e);
                  if (s === 404 || s === 410) {
                    dead.add(d.endpoint);
                    return "dead" as const;
                  }
                  return "failed" as const;
                }),
            ),
          );
          // Done when any device got it, or every device is gone; otherwise try again later.
          if (results.includes("ok") || results.every((x) => x === "dead")) sent.push(r.queue_id);
          else failed.push(r.queue_id);
        }),
      );
      await db.rpc("push_done", { p_sent: sent, p_failed: failed, p_dead_endpoints: [...dead] });
      if (rows.length < maxPerSend) return;
    }
  })()
    .catch(() => {
      // Never let a push problem break the action that triggered it; rows stay queued.
    })
    .finally(() => {
      running = null;
    });
  return running;
}

/** Send what's waiting once the current answer has gone out (server actions, pages, routes). */
export function sendPushSoon(): void {
  if (!pushConfigured()) return;
  after(() => sendWaitingPush());
}
