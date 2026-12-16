/**
 * Offline changes (O2): Approve / Decline answers that wait on this device to be sent show already.
 * Pure code (no database), so it can be tested on its own.
 */
import type { CalendarData } from "@/lib/calendar/types";
import type { OutboxItem } from "@/lib/offline/types";

export type WaitingDecision = "approve" | "decline";

/** appointmentId -> the answer waiting to be sent (the newest one, if there are several). */
export function waitingDecisions(waiting: OutboxItem[]): Map<string, WaitingDecision> {
  const out = new Map<string, WaitingDecision>();
  for (const { change: c } of waiting) {
    if (c.kind === "approveRequest") out.set(c.appointmentId, "approve");
    else if (c.kind === "declineRequest") out.set(c.appointmentId, "decline");
  }
  return out;
}

/** Leaves out the requests answered on this device (they no longer wait for a decision). */
export function withoutDecided<T extends { appointmentId: string }>(requests: T[], waiting: OutboxItem[]): T[] {
  const decided = waitingDecisions(waiting);
  if (decided.size === 0) return requests;
  return requests.filter((r) => !decided.has(r.appointmentId));
}

/**
 * The calendar as it will be once the waiting answers are sent: an approved request is a normal
 * appointment, a declined one is gone. Returns the same object when nothing changes.
 */
export function withWaitingDecisions(data: CalendarData, waiting: OutboxItem[]): CalendarData {
  const decided = waitingDecisions(waiting);
  if (!data.appointments.some((a) => a.status === "requested" && decided.has(a.id))) return data;
  const appointments = data.appointments.flatMap((a) => {
    const d = a.status === "requested" ? decided.get(a.id) : undefined;
    if (d === "decline") return [];
    return d === "approve" ? [{ ...a, status: "scheduled" as const }] : [a];
  });
  return { ...data, appointments };
}
