/**
 * Offline changes (O2): sending one change, and sending the waiting list. No React here (the
 * provider in src/components/offline/outbox.tsx decides WHEN; this decides WHAT happens).
 * Owner: o2-engine. Contract: docs/o2-contract.md.
 *
 * The server is called through `send` (sendChange in the app, a fake in the tests). Three outcomes:
 *  - ok: the server saved it;
 *  - refused: the server answered with an error (e.g. the request's time passed);
 *  - unreachable: it threw, took longer than the time limit, or gave no answer at all (a server
 *    action that redirected to the login page because the session ended). The change may have
 *    reached the server: sending it again is safe (migration 20: a resend counts once).
 */
import type { ActionResult } from "@/lib/calendar/types";
import { withTimeout } from "./copy";
import { addItem, listItems, moveToFailures, removeItem } from "./outbox-store";
import type { OutboxChange, OutboxFailure, OutboxItem } from "./types";

export type Sender = (change: OutboxChange) => Promise<ActionResult<unknown>>;

export type Attempt = { kind: "ok"; data: unknown } | { kind: "refused"; error: string } | { kind: "unreachable" };

/** Sends one change now, within `timeoutMs`. */
export async function attempt(change: OutboxChange, send: Sender, timeoutMs: number): Promise<Attempt> {
  let r: unknown;
  try {
    r = await withTimeout(send(change), timeoutMs);
  } catch {
    return { kind: "unreachable" };
  }
  if (!isResult(r)) return { kind: "unreachable" };
  return r.ok ? { kind: "ok", data: r.data } : { kind: "refused", error: r.error };
}

function isResult(r: unknown): r is ActionResult<unknown> {
  return typeof r === "object" && r !== null && typeof (r as { ok?: unknown }).ok === "boolean";
}

/** A new waiting change (its id made on the device). */
export function newItem(change: OutboxChange, label: string, now = Date.now()): OutboxItem {
  return { id: makeId(now), createdAt: now, label, change };
}

function makeId(now: number): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") return crypto.randomUUID();
  // Plain http on the LAN (dev phone testing) has no randomUUID.
  return `${now.toString(36)}-${Math.random().toString(36).slice(2)}${Math.random().toString(36).slice(2)}`;
}

/** Puts a change on this user's waiting list. False = the device couldn't save it. */
export function enqueue(dbName: string, userId: string, item: OutboxItem): Promise<boolean> {
  return addItem(dbName, userId, item);
}

export type RunResult = {
  /** Sent and off the list, in the order sent. */
  sent: OutboxItem[];
  /** Refused by the server, now on the failures list. */
  failed: OutboxFailure[];
  /** True = stopped because the server couldn't be reached (the rest waits). */
  unreachable: boolean;
};

/**
 * Sends this user's waiting changes, oldest first, one at a time, until the list is empty or the
 * server can't be reached. A change added while this runs is sent too (the list is read again
 * after each one).
 */
export async function runQueue(opts: { dbName: string; userId: string; send: Sender; timeoutMs: number; now?: () => number }): Promise<RunResult> {
  const { dbName, userId, send, timeoutMs, now = Date.now } = opts;
  const result: RunResult = { sent: [], failed: [], unreachable: false };
  for (;;) {
    const [next] = await listItems(dbName, userId);
    if (!next) return result;
    const a = await attempt(next.change, send, timeoutMs);
    if (a.kind === "unreachable") {
      result.unreachable = true;
      return result;
    }
    if (a.kind === "ok") {
      if (!(await removeItem(dbName, next.id))) return result; // the device's database fails: stop rather than resend forever
      result.sent.push(next);
    } else {
      const failure: OutboxFailure = { item: next, error: a.error, at: now() };
      if (!(await moveToFailures(dbName, userId, failure))) return result;
      result.failed.push(failure);
    }
  }
}
