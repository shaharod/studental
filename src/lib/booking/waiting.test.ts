import { describe, expect, it } from "vitest";
import type { Appointment, CalendarData } from "@/lib/calendar/types";
import type { OutboxItem } from "@/lib/offline/types";
import { waitingDecisions, withWaitingDecisions, withoutDecided } from "./waiting";

const item = (kind: "approveRequest" | "declineRequest", appointmentId: string): OutboxItem => ({
  id: `q-${kind}-${appointmentId}`,
  createdAt: 1,
  label: kind,
  change: { kind, appointmentId },
});
const log: OutboxItem = {
  id: "q-log",
  createdAt: 1,
  label: "Log",
  change: { kind: "logProcedure", entryId: "e", requirementId: "r", performedOn: "2026-12-16", asRole: "main" },
};
const appt = (id: string, status?: Appointment["status"]): Appointment => ({
  id,
  kind: "patient",
  ownerUserId: "u1",
  patientId: "p1",
  patientCode: "P-1",
  title: "Filling",
  start: "2026-12-20T08:00:00+02:00",
  end: "2026-12-20T09:00:00+02:00",
  participants: [{ userId: "u1", role: "main" }],
  status,
});
const data: CalendarData = {
  me: { id: "u1", name: "Me" },
  partners: [],
  availability: [],
  appointments: [appt("a"), appt("b", "requested"), appt("c", "requested")],
};

describe("waiting booking answers", () => {
  it("maps each appointment to its waiting answer, the newest winning", () => {
    const m = waitingDecisions([log, item("approveRequest", "b"), item("declineRequest", "c"), item("approveRequest", "c")]);
    expect([...m]).toEqual([
      ["b", "approve"],
      ["c", "approve"],
    ]);
  });

  it("drops answered requests from the waiting list", () => {
    const list = [{ appointmentId: "b" }, { appointmentId: "c" }];
    expect(withoutDecided(list, [item("declineRequest", "b")])).toEqual([{ appointmentId: "c" }]);
    expect(withoutDecided(list, [log])).toBe(list);
  });

  it("shows an approved request as an appointment and hides a declined one", () => {
    const out = withWaitingDecisions(data, [item("approveRequest", "b"), item("declineRequest", "c")]);
    expect(out.appointments.map((a) => [a.id, a.status])).toEqual([
      ["a", undefined],
      ["b", "scheduled"],
    ]);
  });

  it("keeps the same object when no shown request has a waiting answer", () => {
    expect(withWaitingDecisions(data, [log, item("declineRequest", "zzz"), item("declineRequest", "a")])).toBe(data);
  });
});
