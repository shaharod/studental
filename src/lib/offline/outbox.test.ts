import "fake-indexeddb/auto"; // an in-memory IndexedDB, as in a browser
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { appConfig } from "@/config/app.config";
import { clearOutboxOnLogout, countWaitingOnDevice, rememberOutbox } from "./outbox-logout";
import { attempt, enqueue, newItem, runQueue, type Sender } from "./outbox-run";
import { addItem, clearUser, listFailures, listItems, removeFailure } from "./outbox-store";
import type { OutboxChange } from "./types";

const { outboxDbName: DB, serverTimeoutMs } = appConfig.offline;
const A = "11111111-1111-4111-8111-111111111111";
const B = "22222222-2222-4222-8222-222222222222";
const REQ = "33333333-3333-4333-8333-333333333333";

const approve: OutboxChange = { kind: "approveRequest", appointmentId: REQ };
const decline: OutboxChange = { kind: "declineRequest", appointmentId: REQ };
const log = (n: number): OutboxChange => ({ kind: "logProcedure", entryId: `e${n}`, requirementId: REQ, performedOn: "2026-12-16", asRole: "main" });

const ok: Sender = async () => ({ ok: true, data: null });
const down: Sender = () => Promise.reject(new TypeError("Failed to fetch"));

async function clearAll() {
  await clearUser(DB, A);
  await clearUser(DB, B);
}

describe("outbox store", () => {
  beforeEach(clearAll);

  it("lists a user's changes oldest first, whatever order they were added in", async () => {
    await addItem(DB, A, newItem(log(2), "second", 2000));
    await addItem(DB, A, newItem(log(1), "first", 1000));
    await addItem(DB, A, newItem(log(3), "third", 3000));
    expect((await listItems(DB, A)).map((i) => i.label)).toEqual(["first", "second", "third"]);
  });

  it("keeps users apart: another user never sees (or clears) them", async () => {
    await addItem(DB, A, newItem(approve, "a's", 1));
    await addItem(DB, B, newItem(decline, "b's", 2));
    expect((await listItems(DB, A)).map((i) => i.label)).toEqual(["a's"]);
    await clearUser(DB, B);
    expect(await listItems(DB, B)).toEqual([]);
    expect(await listItems(DB, A)).toHaveLength(1);
  });
});

describe("attempt: the three outcomes", () => {
  afterEach(() => vi.useRealTimers());

  it("ok → ok with the server's data", async () => {
    expect(await attempt(approve, async () => ({ ok: true, data: { start: "x" } }), serverTimeoutMs)).toEqual({ kind: "ok", data: { start: "x" } });
  });

  it("server error → refused with its text", async () => {
    expect(await attempt(approve, async () => ({ ok: false, error: "too late" }), serverTimeoutMs)).toEqual({ kind: "refused", error: "too late" });
  });

  it("threw → unreachable", async () => {
    expect(await attempt(approve, down, serverTimeoutMs)).toEqual({ kind: "unreachable" });
  });

  it("no answer at all (a redirect to login) → unreachable, so it is kept", async () => {
    expect(await attempt(approve, async () => undefined as never, serverTimeoutMs)).toEqual({ kind: "unreachable" });
  });

  it("slower than serverTimeoutMs → unreachable", async () => {
    vi.useFakeTimers();
    const slow = attempt(approve, () => new Promise(() => {}), serverTimeoutMs);
    await vi.advanceTimersByTimeAsync(serverTimeoutMs + 1);
    expect(await slow).toEqual({ kind: "unreachable" });
  });
});

describe("runQueue", () => {
  beforeEach(clearAll);

  it("sends oldest first, one at a time, and empties the list", async () => {
    for (const n of [1, 2, 3]) await enqueue(DB, A, newItem(log(n), `log ${n}`, n));
    const order: string[] = [];
    let inFlight = 0;
    const send: Sender = async (c) => {
      inFlight++;
      expect(inFlight).toBe(1);
      await new Promise((r) => setTimeout(r, 1));
      order.push(c.kind === "logProcedure" ? c.entryId : c.kind);
      inFlight--;
      return { ok: true, data: null };
    };
    const r = await runQueue({ dbName: DB, userId: A, send, timeoutMs: serverTimeoutMs });
    expect(order).toEqual(["e1", "e2", "e3"]);
    expect(r.sent.map((i) => i.label)).toEqual(["log 1", "log 2", "log 3"]);
    expect(r.unreachable).toBe(false);
    expect(await listItems(DB, A)).toEqual([]);
  });

  it("a refused change becomes a failure (kept after a reload) and the rest still go", async () => {
    await enqueue(DB, A, newItem(approve, "Approve: Filling", 1));
    await enqueue(DB, A, newItem(log(1), "Log: Filling", 2));
    const send: Sender = async (c) => (c.kind === "approveRequest" ? { ok: false, error: "This request's time has already passed." } : { ok: true, data: null });
    const r = await runQueue({ dbName: DB, userId: A, send, timeoutMs: serverTimeoutMs, now: () => 99 });
    expect(r.sent.map((i) => i.label)).toEqual(["Log: Filling"]);
    expect(r.failed).toEqual([{ item: expect.objectContaining({ label: "Approve: Filling" }), error: "This request's time has already passed.", at: 99 }]);
    expect(await listItems(DB, A)).toEqual([]);
    const failures = await listFailures(DB, A);
    expect(failures.map((f) => f.error)).toEqual(["This request's time has already passed."]);
    await removeFailure(DB, failures[0].item.id);
    expect(await listFailures(DB, A)).toEqual([]);
  });

  it("server unreachable: stops and keeps everything in order", async () => {
    for (const n of [1, 2]) await enqueue(DB, A, newItem(log(n), `log ${n}`, n));
    let calls = 0;
    const send: Sender = async () => {
      calls++;
      if (calls === 2) throw new TypeError("Failed to fetch");
      return { ok: true, data: null };
    };
    const r = await runQueue({ dbName: DB, userId: A, send, timeoutMs: serverTimeoutMs });
    expect(r).toMatchObject({ unreachable: true, failed: [] });
    expect(r.sent.map((i) => i.label)).toEqual(["log 1"]);
    expect((await listItems(DB, A)).map((i) => i.label)).toEqual(["log 2"]);
    expect(calls).toBe(2);
  });

  it("sends only this user's changes", async () => {
    await enqueue(DB, A, newItem(approve, "a's", 1));
    await enqueue(DB, B, newItem(decline, "b's", 2));
    const r = await runQueue({ dbName: DB, userId: A, send: ok, timeoutMs: serverTimeoutMs });
    expect(r.sent.map((i) => i.label)).toEqual(["a's"]);
    expect((await listItems(DB, B)).map((i) => i.label)).toEqual(["b's"]);
  });

  it("a change added while sending is sent in the same run", async () => {
    await enqueue(DB, A, newItem(log(1), "first", 1));
    let added = false;
    const send: Sender = async () => {
      if (!added) {
        added = true;
        await enqueue(DB, A, newItem(log(2), "added meanwhile", 2));
      }
      return { ok: true, data: null };
    };
    const r = await runQueue({ dbName: DB, userId: A, send, timeoutMs: serverTimeoutMs });
    expect(r.sent.map((i) => i.label)).toEqual(["first", "added meanwhile"]);
  });
});

describe("logout", () => {
  beforeEach(async () => {
    await clearAll();
    // Node has no localStorage: a small one in memory, as in a browser.
    const mem = new Map<string, string>();
    vi.stubGlobal("localStorage", {
      getItem: (k: string) => mem.get(k) ?? null,
      setItem: (k: string, v: string) => void mem.set(k, v),
      removeItem: (k: string) => void mem.delete(k),
    });
  });
  afterEach(() => vi.unstubAllGlobals());

  it("counts and deletes only the remembered user's changes", async () => {
    await enqueue(DB, A, newItem(approve, "a1", 1));
    await enqueue(DB, A, newItem(log(1), "a2", 2));
    await enqueue(DB, B, newItem(decline, "b1", 3));
    rememberOutbox(DB, A);
    expect(await countWaitingOnDevice()).toBe(2);
    await clearOutboxOnLogout();
    expect(await listItems(DB, A)).toEqual([]);
    expect(await listItems(DB, B)).toHaveLength(1);
    expect(await countWaitingOnDevice()).toBe(0); // forgotten after logout
  });

  it("nothing remembered: nothing counted, nothing deleted", async () => {
    await enqueue(DB, A, newItem(approve, "a1", 1));
    expect(await countWaitingOnDevice()).toBe(0);
    await clearOutboxOnLogout();
    expect(await listItems(DB, A)).toHaveLength(1);
  });
});
