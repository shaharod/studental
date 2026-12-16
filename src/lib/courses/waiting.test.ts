import { describe, expect, it } from "vitest";
import type { OutboxItem } from "@/lib/offline/types";
import type { CoursesData, LogEntry } from "./types";
import { waitingLogEntries, withWaitingLogs } from "./waiting";

const log = (id: string, performedOn: string): LogEntry => ({
  id,
  requirementId: "r1",
  performedOn,
  role: "main",
  fromAppointment: false,
  appointment: null,
});
const data: CoursesData = {
  courses: [{ id: "c1", name: "Operative", archived: false, createdAt: "2026-12-01T00:00:00Z" }],
  requirements: [{ id: "r1", courseId: "c1", procedure: "Filling", requiredCount: 3, countsAs: "either" }],
  logs: [log("a", "2026-12-15"), log("b", "2026-12-10")],
  toReview: [],
  planned: [],
};
const item = (entryId: string, performedOn: string, requirementId = "r1"): OutboxItem => ({
  id: `q-${entryId}`,
  createdAt: 1,
  label: "Log: Filling",
  change: { kind: "logProcedure", entryId, requirementId, performedOn, asRole: "assistant" },
});
const approve: OutboxItem = { id: "q-x", createdAt: 1, label: "Approve", change: { kind: "approveRequest", appointmentId: "x" } };

describe("waiting log entries", () => {
  it("turns only log changes into entries, marked waiting", () => {
    expect(waitingLogEntries([approve, item("n", "2026-12-12")])).toEqual([
      { id: "n", requirementId: "r1", performedOn: "2026-12-12", role: "assistant", fromAppointment: false, appointment: null, waiting: true },
    ]);
  });

  it("keeps the same data object when nothing waits", () => {
    expect(withWaitingLogs(data, [approve])).toBe(data);
  });

  it("adds waiting entries in date order, newest first", () => {
    const out = withWaitingLogs(data, [item("n", "2026-12-12"), item("m", "2026-12-15")]);
    expect(out.logs.map((l) => l.id)).toEqual(["m", "a", "n", "b"]);
  });

  it("doesn't add an entry the server already has, or one for an unknown requirement", () => {
    expect(withWaitingLogs(data, [item("a", "2026-12-15"), item("z", "2026-12-15", "gone")])).toBe(data);
  });
});
