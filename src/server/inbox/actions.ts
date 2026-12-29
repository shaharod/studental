"use server";
/**
 * Server actions for the Inbox (M2-H). Every rule lives in the database (migration 25): here we
 * only check the input's shape and translate errors.
 *
 * Answering a message (Open the Same, Approve, …) stays with the existing actions
 * (src/server/schedule/actions.ts, src/server/booking/actions.ts); answering does NOT archive:
 * the message stays in the inbox, read, until Archive or inbox.keepDays.
 *
 * All of these need internet. No patient names here: codes only.
 */
import { appConfig } from "@/config/app.config";
import { getT } from "@/lib/i18n/server";
import { toZonedIso } from "@/lib/booking/windows";
import { friendlyError, type DbError } from "@/lib/calendar/errors";
import type { ActionResult } from "@/lib/calendar/types";
import type { BookingMessage, BookingMessageStatus, Inbox, InboxCounts, InboxMessage, MessageRef } from "@/lib/inbox/types";
import type { NoticeOutcome, ScheduleNotice, Span } from "@/lib/schedule/types";
import { z } from "@/lib/zod";
import { requireUser } from "@/server/auth/session";
import { createSupabaseServerClient } from "@/server/supabase/server-client";


async function fail(error: DbError | null | undefined): Promise<{ ok: false; error: string }> {
  const { minDurationMin, maxDurationMin, titleMaxLength } = appConfig.appointment;
  return { ok: false, error: friendlyError(error ?? {}, { minDurationMin, maxDurationMin, titleMaxLength }, undefined, await getT()) };
}

/** ISO with the calendar's offset, like every other calendar action. */
function local(ts: string): string {
  return toZonedIso(Date.parse(ts), appConfig.calendar.timeZone);
}

async function db() {
  await requireUser();
  return createSupabaseServerClient();
}

const refSchema = z.object({ box: z.enum(["schedule", "bookings"]), id: z.uuid() });

type NoticeRow = {
  id: string;
  actor_id: string;
  actor_name: string | null;
  created_at: string;
  opened: Span[];
  removed: Span[];
  read: boolean;
  archived: boolean;
  outcome: NoticeOutcome | null;
  can_open_same: boolean;
  remove_choice: ScheduleNotice["removeChoice"];
  kind: ScheduleNotice["kind"];
  old_name: string | null;
  new_name: string | null;
  device_name: string | null;
};

type BookingRow = {
  id: string;
  appointment_id: string;
  patient_id: string;
  patient_code: string;
  title: string;
  starts_at: string;
  ends_at: string;
  outcome: Exclude<BookingMessageStatus, "waiting"> | null;
  decided_at: string | null;
  created_at: string;
  read: boolean;
  archived: boolean;
  waiting: boolean;
  link_id: string | null;
  token: string | null;
  partner_id: string | null;
  address: string | null;
};

const spans = (list: Span[]) => list.map((s) => ({ start: local(s.start), end: local(s.end) }));

function noticeMessage(n: NoticeRow): InboxMessage {
  const createdAt = local(n.created_at);
  return {
    box: "schedule",
    id: n.id,
    createdAt,
    read: n.read,
    archived: n.archived,
    waiting: false,
    notice: {
      id: n.id,
      kind: n.kind,
      names: n.kind === "name_change" && n.old_name !== null && n.new_name !== null ? { old: n.old_name, new: n.new_name } : null,
      deviceName: n.kind === "device_added" || n.kind === "start_over" ? n.device_name : null,
      actorId: n.actor_id,
      actorName: n.actor_name ?? "",
      createdAt,
      opened: spans(n.opened),
      removed: spans(n.removed),
      seen: n.read,
      outcome: n.outcome,
      canOpenSame: n.can_open_same,
      removeChoice: n.remove_choice,
    },
  };
}

function bookingMessage(b: BookingRow): InboxMessage {
  const start = local(b.starts_at);
  const end = local(b.ends_at);
  // A row the database couldn't settle yet (rare: read between two steps) counts as declined.
  const status: BookingMessageStatus = b.waiting ? "waiting" : (b.outcome ?? "declined");
  const booking: BookingMessage = {
    id: b.id,
    appointmentId: b.appointment_id,
    patientId: b.patient_id,
    patientCode: b.patient_code,
    title: b.title,
    start,
    end,
    status,
    decidedAt: b.decided_at && !b.waiting ? local(b.decided_at) : null,
    request:
      b.waiting && b.link_id && b.token
        ? {
            appointmentId: b.appointment_id,
            linkId: b.link_id,
            token: b.token,
            patientId: b.patient_id,
            patientCode: b.patient_code,
            title: b.title,
            start,
            end,
            partnerId: b.partner_id,
            address: b.address,
          }
        : null,
  };
  return { box: "bookings", id: b.id, createdAt: local(b.created_at), read: b.read, archived: b.archived, waiting: b.waiting, booking };
}

async function counts(supabase: Awaited<ReturnType<typeof db>>): Promise<ActionResult<InboxCounts>> {
  const { data, error } = await supabase.rpc("inbox_counts").single<{ schedule: number; bookings: number }>();
  if (error) return fail(error);
  return { ok: true, data: { schedule: data.schedule ?? 0, bookings: data.bookings ?? 0 } };
}

/** Both tabs, inbox + archive, newest first, with the unread counts. On the way the database moves
 *  old messages to the archive and removes old archived ones (no cron). Loaded when the Inbox opens
 *  and after each change. */
export async function listInbox(): Promise<ActionResult<Inbox>> {
  const supabase = await db();
  const [notices, bookings] = await Promise.all([supabase.rpc("my_inbox_notices"), supabase.rpc("my_inbox_bookings")]);
  if (notices.error) return fail(notices.error);
  if (bookings.error) return fail(bookings.error);
  const c = await counts(supabase);
  if (!c.ok) return c;
  const messages = [
    ...((notices.data ?? []) as NoticeRow[]).map(noticeMessage),
    ...((bookings.data ?? []) as BookingRow[]).map(bookingMessage),
  ].sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
  return { ok: true, data: { messages, counts: c.data } };
}

/** The unread counts only (cheap, no writes): the layout loads it on every page for the red count. */
export async function inboxCounts(): Promise<ActionResult<InboxCounts>> {
  return counts(await db());
}

/** Opening a message marks it read (read = true); Mark as Unread (read = false) makes it bold again.
 *  Returns the fresh counts. */
export async function markMessageRead(ref: MessageRef, read: boolean): Promise<ActionResult<InboxCounts>> {
  const parsed = refSchema.safeParse(ref);
  if (!parsed.success || typeof read !== "boolean") return { ok: false, error: (await getT()).errors.badDetails };
  const supabase = await db();
  const { error } = await supabase.rpc("mark_message_read", { p_box: parsed.data.box, p_id: parsed.data.id, p_read: read });
  return error ? await fail(error) : counts(supabase);
}

/** Archive (box icon): the message moves to the archive. A waiting booking request is refused
 *  ("Approve or decline this request first."). Returns the fresh counts. */
export async function archiveMessage(ref: MessageRef): Promise<ActionResult<InboxCounts>> {
  const parsed = refSchema.safeParse(ref);
  if (!parsed.success) return { ok: false, error: (await getT()).errors.badDetails };
  const supabase = await db();
  const { error } = await supabase.rpc("archive_message", { p_box: parsed.data.box, p_id: parsed.data.id });
  return error ? await fail(error) : counts(supabase);
}

/** Delete (red trash can), for me only: gone from inbox or archive. A waiting booking request is
 *  refused ("Approve or decline this request first."): the screen first asks "Decline it?", runs the
 *  normal Decline, then deletes. Returns the fresh counts. */
export async function deleteMessage(ref: MessageRef): Promise<ActionResult<InboxCounts>> {
  const parsed = refSchema.safeParse(ref);
  if (!parsed.success) return { ok: false, error: (await getT()).errors.badDetails };
  const supabase = await db();
  const { error } = await supabase.rpc("delete_message", { p_box: parsed.data.box, p_id: parsed.data.id });
  return error ? await fail(error) : counts(supabase);
}
