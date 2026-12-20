/**
 * Week templates (M2-D): pure helpers for the Templates screens. No server, no browser APIs.
 *  - sorting rows (weekday, then time) and checking them before saving,
 *  - the short row summary shown on Apply, the Apply date check and its result line.
 */
import { REQUIRED_MISSING } from "@/lib/form-messages";
import type { ApplyResult, TemplateRow } from "./types";

/** The limits the screens need (config schedule.*, sent to the browser with the calendar settings). */
export type ScheduleLimits = {
  templateNameMaxLength: number;
  maxTemplates: number;
  maxTemplateRows: number;
  maxApplyDays: number;
};

/** A row being edited: like TemplateRow, but times may still be empty. */
export type DraftRow = TemplateRow & { key: string };

/** Weekday names in the user's language. 0 = Sunday … 6 = Saturday. */
export function weekdayName(weekday: number, locale: string, width: "short" | "long" = "short"): string {
  // 4 Jan 1970 was a Sunday (UTC).
  return new Intl.DateTimeFormat(locale, { weekday: width, timeZone: "UTC" }).format(Date.UTC(1970, 0, 4 + weekday));
}

/** The 7 weekdays in calendar order, starting on the week's first day. */
export function weekdaysFrom(weekStart: number): number[] {
  return Array.from({ length: 7 }, (_, i) => (weekStart + i) % 7);
}

/** Rows sorted by weekday (in calendar order), then by From, then To. Does not change the list given. */
export function sortRows<T extends TemplateRow>(rows: T[], weekStart = 0): T[] {
  const pos = (d: number) => (d - weekStart + 7) % 7;
  return [...rows].sort((a, b) => pos(a.weekday) - pos(b.weekday) || a.from.localeCompare(b.from) || a.to.localeCompare(b.to));
}

/** "HH:MM" strings compare correctly as text ("09:30" < "10:00" < "24:00"). */
const isTime = (t: string) => /^([01]\d|2[0-3]):[0-5]\d$|^24:00$/.test(t);

/**
 * Checks a template before saving. Returns the one sentence to show, or null when it's fine.
 * Empty name or an empty time → "Please fill in all required fields."; To not after From; two rows
 * overlapping on the same weekday (touching is fine: they join into one slot).
 */
export function checkTemplate(name: string, rows: TemplateRow[], limits: ScheduleLimits, locale: string): string | null {
  if (!name.trim() || rows.some((r) => !r.from || !r.to)) return REQUIRED_MISSING;
  if (name.trim().length > limits.templateNameMaxLength) return `The name can be at most ${limits.templateNameMaxLength} characters.`;
  if (rows.length === 0) return "Add at least one row.";
  if (rows.length > limits.maxTemplateRows) return `A template can have at most ${limits.maxTemplateRows} rows.`;
  if (rows.some((r) => !isTime(r.from) || !isTime(r.to))) return "Please check the times.";
  if (rows.some((r) => r.to <= r.from)) return "Each row's To must be after its From.";
  const sorted = sortRows(rows);
  for (let i = 1; i < sorted.length; i++) {
    const a = sorted[i - 1];
    const b = sorted[i];
    if (a.weekday === b.weekday && b.from < a.to) {
      return `Two rows overlap on ${weekdayName(a.weekday, locale, "long")}.`;
    }
  }
  return null;
}

/** "Sun 10:00–13:00 · Mon 10:00–13:00, 14:00–16:00 · Thu 10:00–13:00": one group per weekday. */
export function rowsSummary(rows: TemplateRow[], locale: string, weekStart = 0): string {
  const groups: { weekday: number; times: string[] }[] = [];
  for (const r of sortRows(rows, weekStart)) {
    const last = groups[groups.length - 1];
    const time = `${r.from}–${r.to}`;
    if (last?.weekday === r.weekday) last.times.push(time);
    else groups.push({ weekday: r.weekday, times: [time] });
  }
  return groups.map((g) => `${weekdayName(g.weekday, locale)} ${g.times.join(", ")}`).join(" · ");
}

/** Days from one local date to another, both included ("2027-03-01" to "2027-03-07" = 7). */
export function daysIncluded(from: string, to: string): number {
  const ms = (d: string) => Date.UTC(+d.slice(0, 4), +d.slice(5, 7) - 1, +d.slice(8, 10));
  return Math.round((ms(to) - ms(from)) / 86_400_000) + 1;
}

/** Checks Apply's From / To (local dates "YYYY-MM-DD"). Returns the sentence to show, or null. */
export function checkApplyRange(from: string, to: string, maxDays: number): string | null {
  if (!from || !to) return REQUIRED_MISSING;
  if (to < from) return "To must be on or after From.";
  if (daysIncluded(from, to) > maxDays) return `At most ${maxDays} days at a time.`;
  return null;
}

/** "7 slots added. 1 skipped (past, booked or already open)." */
export function applyResultText({ added, skipped }: ApplyResult): string {
  const a = added === 0 ? "No slots added." : added === 1 ? "1 slot added." : `${added} slots added.`;
  return skipped === 0 ? a : `${a} ${skipped} skipped (past, booked or already open).`;
}
