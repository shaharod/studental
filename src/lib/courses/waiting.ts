/**
 * Offline changes (O2): procedures logged on this device that wait to be sent count already.
 * Pure code (no database), so it can be tested on its own.
 */
import type { OutboxItem } from "@/lib/offline/types";
import type { CoursesData, LogEntry } from "./types";

/** The waiting "log a procedure" changes as log entries (marked `waiting`). */
export function waitingLogEntries(waiting: OutboxItem[]): LogEntry[] {
  const entries: LogEntry[] = [];
  for (const item of waiting) {
    const c = item.change;
    if (c.kind !== "logProcedure") continue;
    entries.push({
      id: c.entryId,
      requirementId: c.requirementId,
      performedOn: c.performedOn,
      role: c.asRole,
      fromAppointment: false,
      appointment: null,
      waiting: true,
    });
  }
  return entries;
}

/**
 * The courses data with the waiting log entries added (newest date first, like the server's order).
 * An entry the server already has (sent, but its queue item not removed yet) isn't added twice.
 * Returns the same object when nothing waits.
 */
export function withWaitingLogs(data: CoursesData, waiting: OutboxItem[]): CoursesData {
  const known = new Set(data.logs.map((l) => l.id));
  const extra = waitingLogEntries(waiting).filter((e) => !known.has(e.id) && data.requirements.some((r) => r.id === e.requirementId));
  if (extra.length === 0) return data;
  // Stable sort: same-day entries keep their order, the waiting ones (newest) first.
  const logs = [...extra.reverse(), ...data.logs].sort((a, b) => (a.performedOn < b.performedOn ? 1 : a.performedOn > b.performedOn ? -1 : 0));
  return { ...data, logs };
}
