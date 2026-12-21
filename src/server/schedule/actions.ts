"use server";
/**
 * Server actions for week templates and shared-slot notices (M2-D). Every rule lives in the
 * database (migration 21): here we only check the input's shape and translate errors.
 *
 * All of these need internet (they involve partners or the shared calendar): no offline queue.
 * No patient data here at all.
 */
import { z } from "@/lib/zod";
import { appConfig } from "@/config/app.config";
import { toZonedIso } from "@/lib/booking/windows";
import { friendlyError, type DbError } from "@/lib/calendar/errors";
import type { ActionResult } from "@/lib/calendar/types";
import type {
  ApplyResult,
  ApplyTemplateInput,
  NoticeOutcome,
  SaveTemplateInput,
  ScheduleNotice,
  ScheduleNotices,
  Span,
  TemplateRow,
  WeekTemplate,
} from "@/lib/schedule/types";
import { requireUser } from "@/server/auth/session";
import { sendPushSoon } from "@/server/admin/push-send";
import { createSupabaseServerClient } from "@/server/supabase/server-client";

const BAD_INPUT = "Please check the details and try again.";

function fail(error: DbError | null | undefined): { ok: false; error: string } {
  const { gridMin, minDurationMin, maxDurationMin, titleMaxLength } = appConfig.appointment;
  return { ok: false, error: friendlyError(error ?? {}, { gridMin, minDurationMin, maxDurationMin, titleMaxLength }) };
}

/** ISO with the calendar's offset, like every other calendar action. */
function local(ts: string): string {
  return toZonedIso(Date.parse(ts), appConfig.calendar.timeZone);
}

async function db() {
  await requireUser();
  return createSupabaseServerClient();
}

const hhmm = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$|^24:00$/);
const day = z.iso.date();
const id = z.uuid();
const rowSchema = z.object({
  weekday: z.number().int().min(0).max(6),
  from: hhmm,
  to: hhmm,
  visibleTo: z.array(z.uuid()).nullable(),
});
const saveSchema = z.object({
  id: z.uuid().nullable(),
  name: z.string().trim().min(1).max(appConfig.schedule.templateNameMaxLength),
  rows: z.array(rowSchema).min(1).max(appConfig.schedule.maxTemplateRows),
});

// --- templates -------------------------------------------------------------------------------------

/** My week templates, by name. */
export async function listTemplates(): Promise<ActionResult<WeekTemplate[]>> {
  const supabase = await db();
  const { data, error } = await supabase.rpc("my_week_templates");
  if (error) return fail(error);
  return {
    ok: true,
    data: (data ?? []).map((t: { id: string; name: string; updated_at: string; rows: TemplateRow[] }) => ({
      id: t.id,
      name: t.name,
      rows: t.rows,
      updatedAt: t.updated_at,
    })),
  };
}

/** Create (id null) or replace a template (name + all its rows). Returns its id. */
export async function saveTemplate(input: SaveTemplateInput): Promise<ActionResult<{ id: string }>> {
  const parsed = saveSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: BAD_INPUT };
  const supabase = await db();
  const { data, error } = await supabase.rpc("save_week_template", {
    p_id: parsed.data.id,
    p_name: parsed.data.name,
    p_rows: parsed.data.rows,
  });
  return error ? fail(error) : { ok: true, data: { id: data as string } };
}

/** Delete a template. Slots it already filled in stay. */
export async function deleteTemplate(templateId: string): Promise<ActionResult> {
  if (!id.safeParse(templateId).success) return { ok: false, error: BAD_INPUT };
  const supabase = await db();
  const { error } = await supabase.rpc("delete_week_template", { p_id: templateId });
  return error ? fail(error) : { ok: true, data: null };
}

/** Fill in every week of the range with the template's slots (past, booked and already-open times
 *  skipped; nothing removed). Partners who can see new slots get ONE notice each. */
export async function applyTemplate(input: ApplyTemplateInput): Promise<ActionResult<ApplyResult>> {
  const parsed = z.object({ templateId: id, from: day, to: day }).safeParse(input);
  if (!parsed.success) return { ok: false, error: BAD_INPUT };
  const supabase = await db();
  const { data, error } = await supabase
    .rpc("apply_week_template", { p_template: parsed.data.templateId, p_from: parsed.data.from, p_to: parsed.data.to })
    .single<ApplyResult>();
  if (error) return fail(error);
  sendPushSoon();
  return { ok: true, data: { added: data.added, skipped: data.skipped } };
}

// --- notices ---------------------------------------------------------------------------------------

type NoticeRow = {
  id: string;
  actor_id: string;
  actor_name: string | null;
  created_at: string;
  opened: Span[];
  removed: Span[];
  seen: boolean;
  outcome: NoticeOutcome | null;
  can_open_same: boolean;
  remove_choice: ScheduleNotice["removeChoice"];
  kind: ScheduleNotice["kind"];
};

const spans = (list: Span[]) => list.map((s) => ({ start: local(s.start), end: local(s.end) }));

/** The Schedule section + the archive. */
export async function listScheduleNotices(): Promise<ActionResult<ScheduleNotices>> {
  const supabase = await db();
  const { data, error } = await supabase.rpc("my_schedule_notices");
  if (error) return fail(error);
  const all: ScheduleNotice[] = ((data ?? []) as NoticeRow[]).map((n) => ({
    id: n.id,
    kind: n.kind,
    actorId: n.actor_id,
    actorName: n.actor_name ?? "",
    createdAt: local(n.created_at),
    opened: spans(n.opened),
    removed: spans(n.removed),
    seen: n.seen,
    outcome: n.outcome,
    canOpenSame: n.can_open_same,
    removeChoice: n.remove_choice,
  }));
  return { ok: true, data: { current: all.filter((n) => !n.outcome), past: all.filter((n) => n.outcome) } };
}

/** How many notices count on the inbox icon (not seen and not answered). Cheap: for the layout. */
export async function scheduleNoticeCount(): Promise<ActionResult<number>> {
  const supabase = await db();
  const { data, error } = await supabase.rpc("schedule_notice_count");
  return error ? fail(error) : { ok: true, data: (data as number) ?? 0 };
}

/** The inbox was opened: every notice I have now stops counting (they stay in the Schedule section). */
export async function markNoticesSeen(): Promise<ActionResult> {
  const supabase = await db();
  const { error } = await supabase.rpc("mark_notices_seen");
  return error ? fail(error) : { ok: true, data: null };
}

/** Open the Same: open the notice's still-future opened times for me too, visible to the partner
 *  (times I'm booked skipped). The partner then gets a notice of their own. */
export async function openTheSame(noticeId: string): Promise<ActionResult<ApplyResult>> {
  if (!id.safeParse(noticeId).success) return { ok: false, error: BAD_INPUT };
  const supabase = await db();
  const { data, error } = await supabase.rpc("open_the_same", { p_notice: noticeId }).single<ApplyResult>();
  if (error) return fail(error);
  sendPushSoon();
  return { ok: true, data: { added: data.added, skipped: data.skipped } };
}

/** Remove Mine Too / Stop Showing It to <partner>: for the notice's removed times, my matching slots
 *  visible only to that partner are removed; ones also visible to others stop showing to that partner.
 *  Only the same hours are touched. Returns what was done ("ok" = nothing of mine matched any more). */
export async function matchRemoval(noticeId: string): Promise<ActionResult<Extract<NoticeOutcome, "removed_mine" | "stopped_showing" | "ok">>> {
  if (!id.safeParse(noticeId).success) return { ok: false, error: BAD_INPUT };
  const supabase = await db();
  const { data, error } = await supabase.rpc("match_removal", { p_notice: noticeId });
  if (error) return fail(error);
  sendPushSoon();
  return { ok: true, data };
}

/** OK or Not Now: the notice moves to the archive, nothing else changes. */
export async function dismissNotice(noticeId: string, outcome: Extract<NoticeOutcome, "ok" | "not_now">): Promise<ActionResult> {
  if (!id.safeParse(noticeId).success || !["ok", "not_now"].includes(outcome)) return { ok: false, error: BAD_INPUT };
  const supabase = await db();
  const { error } = await supabase.rpc("dismiss_notice", { p_notice: noticeId, p_outcome: outcome });
  return error ? fail(error) : { ok: true, data: null };
}
