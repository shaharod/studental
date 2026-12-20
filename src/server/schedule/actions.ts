"use server";
/**
 * Server actions for week templates and shared-slot notices (M2-D).
 *
 * STAND-INS for now (the lead replaces each with the real database call): templates are kept in
 * this server's memory (lost on restart), notices are made-up rows. The signatures stay the same.
 *
 * All of these need internet (they involve partners or the shared calendar): no offline queue.
 */
import type { ActionResult } from "@/lib/calendar/types";
import type {
  ApplyResult,
  ApplyTemplateInput,
  NoticeOutcome,
  SaveTemplateInput,
  ScheduleNotice,
  ScheduleNotices,
  WeekTemplate,
} from "@/lib/schedule/types";
import { requireUser } from "@/server/auth/session";

// --- stand-in memory (removed when the database is in) -------------------------------------------
const fakeTemplates = new Map<string, WeekTemplate[]>();

function fakeNotices(): ScheduleNotice[] {
  const day = 24 * 3600 * 1000;
  const at = (d: number, h: number) => new Date(Math.floor(Date.now() / day) * day + d * day + h * 3600 * 1000).toISOString();
  const weekly = (d: number) => [0, 1, 2, 3].map((w) => ({ start: at(d + 7 * w, 8), end: at(d + 7 * w, 11) }));
  return [
    { id: "n1", actorId: "p1", actorName: "Meredith", createdAt: at(0, 6), opened: weekly(3), removed: [], seen: false, outcome: null, canOpenSame: true, removeChoice: null },
    { id: "n2", actorId: "p1", actorName: "Meredith", createdAt: at(0, 5), opened: [], removed: [{ start: at(5, 8), end: at(5, 11) }], seen: false, outcome: null, canOpenSame: false, removeChoice: "remove_mine" },
    { id: "n3", actorId: "p2", actorName: "Cristina", createdAt: at(-1, 9), opened: [], removed: [{ start: at(6, 9), end: at(6, 10) }], seen: true, outcome: null, canOpenSame: false, removeChoice: "stop_showing" },
    { id: "n4", actorId: "p2", actorName: "Cristina", createdAt: at(-2, 9), opened: [{ start: at(4, 12), end: at(4, 14) }], removed: [{ start: at(4, 9), end: at(4, 11) }], seen: true, outcome: null, canOpenSame: true, removeChoice: null },
    { id: "n5", actorId: "p1", actorName: "Meredith", createdAt: at(-3, 9), opened: weekly(1), removed: [], seen: true, outcome: "opened_same", canOpenSame: false, removeChoice: null },
    { id: "n6", actorId: "p1", actorName: "Meredith", createdAt: at(-4, 9), opened: weekly(2), removed: [], seen: true, outcome: "not_now", canOpenSame: true, removeChoice: null },
  ];
}

// --- templates -------------------------------------------------------------------------------------

/** My week templates, by name. */
export async function listTemplates(): Promise<ActionResult<WeekTemplate[]>> {
  const user = await requireUser();
  return { ok: true, data: fakeTemplates.get(user.id) ?? [] };
}

/** Create (id null) or replace a template (name + all its rows). Returns its id. */
export async function saveTemplate(input: SaveTemplateInput): Promise<ActionResult<{ id: string }>> {
  const user = await requireUser();
  const list = fakeTemplates.get(user.id) ?? [];
  const id = input.id ?? crypto.randomUUID();
  const t: WeekTemplate = { id, name: input.name.trim(), rows: input.rows, updatedAt: new Date().toISOString() };
  fakeTemplates.set(user.id, [...list.filter((x) => x.id !== id), t].sort((a, b) => a.name.localeCompare(b.name)));
  return { ok: true, data: { id } };
}

/** Delete a template. Slots it already filled in stay. */
export async function deleteTemplate(id: string): Promise<ActionResult> {
  const user = await requireUser();
  fakeTemplates.set(user.id, (fakeTemplates.get(user.id) ?? []).filter((x) => x.id !== id));
  return { ok: true, data: null };
}

/** Fill in every week of the range with the template's slots (past, booked and already-open times
 *  skipped; nothing removed). Partners who can see new slots get ONE notice each. */
export async function applyTemplate(input: ApplyTemplateInput): Promise<ActionResult<ApplyResult>> {
  await requireUser();
  void input;
  return { ok: true, data: { added: 7, skipped: 1 } };
}

// --- notices ---------------------------------------------------------------------------------------

/** The Schedule section + the archive. */
export async function listScheduleNotices(): Promise<ActionResult<ScheduleNotices>> {
  await requireUser();
  const all = fakeNotices();
  return { ok: true, data: { current: all.filter((n) => !n.outcome), past: all.filter((n) => n.outcome) } };
}

/** How many notices count on the inbox icon (not seen and not answered). Cheap: for the layout. */
export async function scheduleNoticeCount(): Promise<ActionResult<number>> {
  await requireUser();
  return { ok: true, data: fakeNotices().filter((n) => !n.seen && !n.outcome).length };
}

/** The inbox was opened: every notice I have now stops counting (they stay in the Schedule section). */
export async function markNoticesSeen(): Promise<ActionResult> {
  await requireUser();
  return { ok: true, data: null };
}

/** Open the Same: open the notice's still-future opened times for me too, visible to the partner
 *  (times I'm booked skipped; all or nothing). The partner then gets a notice of their own. */
export async function openTheSame(noticeId: string): Promise<ActionResult<ApplyResult>> {
  await requireUser();
  void noticeId;
  return { ok: true, data: { added: 4, skipped: 0 } };
}

/** Remove Mine Too / Stop Showing It to <partner>: for the notice's removed times, my matching slots
 *  visible only to that partner are removed; ones also visible to others stop showing to that partner.
 *  Only the same hours are touched. */
export async function matchRemoval(noticeId: string): Promise<ActionResult> {
  await requireUser();
  void noticeId;
  return { ok: true, data: null };
}

/** OK or Not Now: the notice moves to the archive, nothing else changes. */
export async function dismissNotice(noticeId: string, outcome: Extract<NoticeOutcome, "ok" | "not_now">): Promise<ActionResult> {
  await requireUser();
  void noticeId;
  void outcome;
  return { ok: true, data: null };
}
