"use server";
/**
 * Server actions for the Inbox (M2-H). Every rule lives in the database (migration 25): here we
 * only check the input's shape and translate errors.
 *
 * STAND-INS until the database is merged: made-up messages kept in server memory (lost on a
 * restart), the same signatures afterwards. They cover every case the screens show.
 *
 * Answering a message (Open the Same, Approve, …) stays with the existing actions
 * (src/server/schedule/actions.ts, src/server/booking/actions.ts); answering does NOT archive
 * any more: the message stays in the inbox, read, until inbox.keepDays or Archive.
 */
import { appConfig } from "@/config/app.config";
import type { ActionResult } from "@/lib/calendar/types";
import type { Inbox, InboxCounts, InboxMessage, MessageRef } from "@/lib/inbox/types";
import { toZonedIso } from "@/lib/booking/windows";
import { requireUser } from "@/server/auth/session";

const BAD_INPUT = "Please check the details and try again.";
const DAY = 86_400_000;

function local(ms: number): string {
  return toZonedIso(ms, appConfig.calendar.timeZone);
}

/** Stand-in data: built once per server process. */
let fake: InboxMessage[] | null = null;
function stand(): InboxMessage[] {
  if (fake) return fake;
  const now = Date.now();
  const at = (days: number, h = 0) => local(now + days * DAY + h * 3_600_000);
  const span = (days: number, from: number, to: number) => ({ start: at(days, from), end: at(days, to) });
  const notice = (over: Partial<InboxMessage & { box: "schedule" }> & { id: string; daysAgo: number; n: Partial<import("@/lib/schedule/types").ScheduleNotice> }) => {
    const createdAt = at(-over.daysAgo);
    const m: InboxMessage = {
      box: "schedule",
      id: over.id,
      createdAt,
      read: over.read ?? false,
      archived: over.archived ?? false,
      waiting: false,
      notice: {
        id: over.id,
        kind: "change",
        actorId: "00000000-0000-4000-8000-000000000002",
        actorName: "Cristina",
        createdAt,
        opened: [],
        removed: [],
        seen: over.read ?? false,
        outcome: null,
        canOpenSame: false,
        removeChoice: null,
        ...over.n,
      },
    };
    return m;
  };
  const booking = (id: string, daysAgo: number, inDays: number, status: "waiting" | "approved" | "declined" | "expired", read: boolean, archived = false): InboxMessage => {
    const s = span(inDays, 10, 11);
    const appointmentId = `00000000-0000-4000-8000-0000000001${id.slice(-2)}`;
    const patientId = "00000000-0000-4000-8000-000000000201";
    return {
      box: "bookings",
      id,
      createdAt: at(-daysAgo),
      read,
      archived,
      waiting: status === "waiting",
      booking: {
        id,
        appointmentId,
        patientId,
        patientCode: "P-7K2M",
        title: "Crown prep",
        start: s.start,
        end: s.end,
        status,
        decidedAt: status === "waiting" ? null : at(-daysAgo + 0.1),
        request:
          status === "waiting"
            ? {
                appointmentId,
                linkId: "00000000-0000-4000-8000-000000000301",
                token: "stand-in-token",
                patientId,
                patientCode: "P-7K2M",
                title: "Crown prep",
                start: s.start,
                end: s.end,
                partnerId: null,
                address: "Clinic 3, second floor",
              }
            : null,
      },
    };
  };
  fake = [
    notice({ id: "00000000-0000-4000-8000-000000000a01", daysAgo: 0.01, n: { opened: [span(3, 16, 17)], canOpenSame: true } }),
    notice({ id: "00000000-0000-4000-8000-000000000a02", daysAgo: 0.2, n: { removed: [span(4, 10, 13)], removeChoice: "remove_mine" } }),
    notice({ id: "00000000-0000-4000-8000-000000000a03", daysAgo: 1, read: true, n: { actorName: "Meredith", opened: [span(5, 12, 14)], removed: [span(5, 10, 11)], canOpenSame: true, removeChoice: "stop_showing" } }),
    notice({ id: "00000000-0000-4000-8000-000000000a04", daysAgo: 2, read: true, n: { kind: "approved", opened: [span(6, 9, 12)] } }),
    notice({ id: "00000000-0000-4000-8000-000000000a05", daysAgo: 3, read: true, n: { opened: [span(2, 14, 16)], outcome: "opened_same" } }),
    notice({ id: "00000000-0000-4000-8000-000000000a06", daysAgo: 9, read: true, archived: true, n: { removed: [span(-8, 10, 12)], outcome: "ok" } }),
    booking("00000000-0000-4000-8000-000000000b01", 0.05, 5, "waiting", false),
    booking("00000000-0000-4000-8000-000000000b02", 1.5, 6, "waiting", true),
    booking("00000000-0000-4000-8000-000000000b03", 2, 4, "approved", true),
    booking("00000000-0000-4000-8000-000000000b04", 12, -10, "expired", true, true),
    booking("00000000-0000-4000-8000-000000000b05", 10, -5, "declined", true, true),
  ];
  return fake;
}

function countsOf(messages: InboxMessage[]): InboxCounts {
  const unread = (box: InboxMessage["box"]) => messages.filter((m) => m.box === box && !m.read && !m.archived).length;
  return { schedule: unread("schedule"), bookings: unread("bookings") };
}

const isRef = (r: MessageRef) =>
  (r?.box === "schedule" || r?.box === "bookings") && typeof r.id === "string" && /^[0-9a-f-]{36}$/i.test(r.id);

function find(ref: MessageRef): InboxMessage | undefined {
  return stand().find((m) => m.box === ref.box && m.id === ref.id);
}

/** Both tabs, inbox + archive, newest first, with the unread counts. On the way the database moves
 *  old messages to the archive and removes old archived ones (no cron). Loaded when the Inbox opens
 *  and after each change. */
export async function listInbox(): Promise<ActionResult<Inbox>> {
  await requireUser();
  const messages = [...stand()].sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
  return { ok: true, data: { messages, counts: countsOf(messages) } };
}

/** The unread counts only (cheap): the layout loads it on every page for the red count. */
export async function inboxCounts(): Promise<ActionResult<InboxCounts>> {
  await requireUser();
  return { ok: true, data: countsOf(stand()) };
}

/** Opening a message marks it read (read = true); Mark as Unread (read = false) makes it bold again.
 *  Returns the fresh counts. */
export async function markMessageRead(ref: MessageRef, read: boolean): Promise<ActionResult<InboxCounts>> {
  await requireUser();
  const m = isRef(ref) ? find(ref) : undefined;
  if (!m || typeof read !== "boolean") return { ok: false, error: BAD_INPUT };
  m.read = read;
  if (m.box === "schedule") m.notice.seen = read;
  return { ok: true, data: countsOf(stand()) };
}

/** Archive (box icon): the message moves to the archive. A waiting booking request can't be
 *  archived (refused: "Approve or decline this request first."). Returns the fresh counts. */
export async function archiveMessage(ref: MessageRef): Promise<ActionResult<InboxCounts>> {
  await requireUser();
  const m = isRef(ref) ? find(ref) : undefined;
  if (!m) return { ok: false, error: BAD_INPUT };
  if (m.waiting) return { ok: false, error: "Approve or decline this request first." };
  m.archived = true;
  return { ok: true, data: countsOf(stand()) };
}

/** Delete (red trash can), for me only: gone from inbox or archive. A waiting booking request is
 *  refused ("Approve or decline this request first."): the screen first asks "Decline it?", runs the
 *  normal Decline, then deletes. Returns the fresh counts. */
export async function deleteMessage(ref: MessageRef): Promise<ActionResult<InboxCounts>> {
  await requireUser();
  const m = isRef(ref) ? find(ref) : undefined;
  if (!m) return { ok: false, error: BAD_INPUT };
  if (m.waiting) return { ok: false, error: "Approve or decline this request first." };
  fake = stand().filter((x) => x !== m);
  return { ok: true, data: countsOf(stand()) };
}
