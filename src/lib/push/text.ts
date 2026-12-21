/**
 * Push notifications (N1): the words a notification shows. Pure functions (unit-tested).
 *
 * PRIVACY: the input is only times, the notice's spans and the partner's first name. There is no
 * field for a patient name, phone, code or procedure, so none can reach a notification (a lock screen
 * may be seen by others; the push services carry the message).
 *
 *   booking request → "New Booking Request" · "Tue 17 Dec, 10:00"
 *   schedule notice → "Shared Slots Changed" · "Meredith opened Sundays, 10:00–13:00, 1 Mar – 30 Jun."
 *   approved        → "Open Slots Approved" · "Meredith approved your open slots: Sundays, 10:00–13:00, …"
 */
import { DateTime } from "luxon";
import { inboxRoute } from "@/lib/app-routes";
import { noticeSentence, type NoticeTextOptions } from "@/lib/schedule/notice-text";
import type { Span } from "@/lib/schedule/types";
import type { PushKind, PushPayload } from "./types";

export const PUSH_TITLES = {
  bookingRequest: "New Booking Request",
  scheduleChange: "Shared Slots Changed",
  scheduleApproved: "Open Slots Approved",
} as const;

/** One waiting notification, as the server takes it from the queue (only what the text needs). */
export type PushItem =
  | { kind: Extract<PushKind, "booking_request">; sourceKey: string; startsAt: string; badge: number }
  | {
      kind: Extract<PushKind, "schedule_notice">;
      sourceKey: string;
      noticeKind: "change" | "approved";
      actorName: string;
      opened: Span[];
      removed: Span[];
      badge: number;
    };

/** "Tue 17 Dec, 10:00" (with the year when it isn't this year). */
export function whenText(iso: string, o: Pick<NoticeTextOptions, "timeZone" | "locale" | "now">): string {
  const t = DateTime.fromISO(iso, { zone: o.timeZone }).setLocale(o.locale);
  const thisYear = DateTime.fromISO(o.now, { zone: o.timeZone }).year;
  return t.toFormat(t.year === thisYear ? "ccc d LLL, HH:mm" : "ccc d LLL yyyy, HH:mm");
}

export function pushPayload(item: PushItem, o: NoticeTextOptions): PushPayload {
  const url = inboxRoute();
  if (item.kind === "booking_request") {
    return { title: PUSH_TITLES.bookingRequest, body: whenText(item.startsAt, o), url, badge: item.badge, tag: `request-${item.sourceKey}` };
  }
  const title = item.noticeKind === "approved" ? PUSH_TITLES.scheduleApproved : PUSH_TITLES.scheduleChange;
  const body = noticeSentence({ kind: item.noticeKind, actorName: item.actorName, opened: item.opened, removed: item.removed }, o);
  return { title, body, url, badge: item.badge, tag: `notice-${item.sourceKey}` };
}
