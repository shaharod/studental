/**
 * Push notifications (N1): the words a notification shows. Pure functions (unit-tested).
 *
 * PRIVACY: the input is only times, the notice's spans and the partner's first name. There is no
 * field for a patient name, phone, code or procedure, so none can reach a notification (a lock screen
 * may be seen by others; the push services carry the message).
 *
 * The title says who did what; the body says when (user, 2026-12-21: a general title like
 * "Shared Slots Changed" told too little):
 *   booking request → "New booking request" · "Tue 17 Dec, 10:00"
 *   opened          → "Meredith opened shared slots" · "Sundays, 10:00–13:00, 1 Mar – 30 Jun"
 *   removed         → "Meredith removed shared slots" · "Sun 12 Apr, 10:00–13:00"
 *   both            → "Meredith changed shared slots" · "Opened Sun 12 Apr, 12:00–14:00. Removed Sun 12 Apr, 10:00–11:00"
 *   approved        → "Meredith approved your open slots" · "Sundays, 10:00–13:00, 1 Mar – 30 Jun"
 *   device added    → "New device added" · "Safari on iPhone" (one of MY devices approved it)
 */
import { DateTime } from "luxon";
import { inboxRoute } from "@/lib/app-routes";
import { getMessages } from "@/lib/i18n/messages";
import { describeSpans, nameChangeSentence, startOverSentence, type NoticeTextOptions } from "@/lib/schedule/notice-text";
import type { Span } from "@/lib/schedule/types";
import type { PushKind, PushPayload } from "./types";

/** English titles (kept for old callers; pushPayload takes the reader's words from `o.texts`). */
export const PUSH_TITLES = {
  bookingRequest: "New booking request",
  opened: (who: string) => `${who} opened shared slots`,
  removed: (who: string) => `${who} removed shared slots`,
  changed: (who: string) => `${who} changed shared slots`,
  approved: (who: string) => `${who} approved your open slots`,
  nameChange: (oldName: string) => `${oldName} changed their name`,
  deviceAdded: "New device added",
  startOver: "Your account started over",
} as const;

/** One waiting notification, as the server takes it from the queue (only what the text needs). */
export type PushItem =
  | { kind: Extract<PushKind, "booking_request">; sourceKey: string; startsAt: string; badge: number }
  | {
      kind: Extract<PushKind, "schedule_notice">;
      sourceKey: string;
      noticeKind: "change" | "approved" | "name_change" | "device_added" | "start_over";
      actorName: string;
      /** For "name_change": full names before and after. */
      names?: { old: string; new: string } | null;
      /** For "device_added": the new device's name. */
      deviceName?: string | null;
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

/** `o.texts`: the RECIPIENT's words (messagesFor(their locale, address_as).notices); English when left out. */
export function pushPayload(item: PushItem, o: NoticeTextOptions): PushPayload {
  const w = o.texts ?? getMessages("en", null).notices;
  const url = inboxRoute(item.kind === "booking_request" ? "bookings" : "schedule");
  if (item.kind === "booking_request") {
    return { title: w.lineBookingRequest, body: whenText(item.startsAt, o), url, badge: item.badge, tag: `request-${item.sourceKey}` };
  }
  const who = item.actorName;
  const opened = describeSpans(item.opened, o);
  const removed = describeSpans(item.removed, o);
  let title: string;
  let body: string;
  if (item.noticeKind === "name_change") {
    const old = item.names?.old || who;
    return { title: w.lineNameChange(old), body: nameChangeSentence(item.names ?? null, who, w), url, badge: item.badge, tag: `notice-${item.sourceKey}` };
  }
  if (item.noticeKind === "start_over") {
    return { title: w.lineStartOver, body: startOverSentence(item.deviceName, w), url, badge: item.badge, tag: `notice-${item.sourceKey}` };
  }
  if (item.noticeKind === "device_added") {
    return { title: w.lineDeviceAdded, body: item.deviceName || "", url, badge: item.badge, tag: `notice-${item.sourceKey}` };
  }
  if (item.noticeKind === "approved") [title, body] = [w.lineApproved(who), opened];
  else if (opened && removed) [title, body] = [w.lineChanged(who), w.pushChangedBody(opened, removed)];
  else if (removed) [title, body] = [w.lineRemoved(who), removed];
  else [title, body] = [w.lineOpened(who), opened];
  return { title, body, url, badge: item.badge, tag: `notice-${item.sourceKey}` };
}
