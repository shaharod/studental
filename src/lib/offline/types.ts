/**
 * Offline (O1 + O2): shared shapes. Contracts: docs/offline-contract.md, docs/o2-contract.md (only the lead changes this file).
 */
import type { BookingDecision } from "@/lib/booking/types";

/**
 * The answer of withOfflineCopy:
 *  - ok + savedAt null: fresh from the server (and now saved on the device);
 *  - ok + savedAt a time (ms): the server couldn't be reached, this is the copy saved then;
 *  - not ok + offline true: the server couldn't be reached and nothing was saved (error = NOT_SAVED_OFFLINE);
 *  - not ok + offline false: the server answered with an error (passed through, nothing saved).
 */
export type CopyResult<T> =
  | { ok: true; data: T; savedAt: number | null }
  | { ok: false; error: string; offline: boolean };

/** What useConnection() gives every screen. */
export type ConnectionState = {
  /** False while there's no connection or the server doesn't answer. */
  online: boolean;
  /** The oldest saved copy shown on this screen (ms), or null when everything is fresh. */
  lastUpdated: number | null;
  /** A screen tells the bar it is showing a copy saved at this time (from CopyResult.savedAt). */
  reportCopy: (savedAt: number) => void;
};

/** The part of the config the offline code needs in the browser (made by offlineSettings() on the server). */
export type OfflineSettings = {
  serverTimeoutMs: number;
  recheckSec: number;
  weeksBack: number;
  weeksAhead: number;
  warmMaxPages: number;
  pageCachePrefix: string;
  localDbName: string;
  /** O2: changes waiting to be sent (see config offline.outboxDbName). */
  outboxDbName: string;
  outboxRetrySec: number;
  /** The Offline bar shows its details too (config offline.showDetails). */
  showDetails: boolean;
  timeZone: string;
  weekStart: number;
};

// ---------------------------------------------------------------------------
// Offline changes (O2). Contract: docs/o2-contract.md (only o2-lead changes this part).
// ---------------------------------------------------------------------------

/** The changes that may wait on the device. Nothing else is ever queued. */
export type OutboxChange =
  | { kind: "approveRequest"; appointmentId: string }
  | { kind: "declineRequest"; appointmentId: string }
  | {
      kind: "logProcedure";
      /** Made on the device (crypto.randomUUID): the log entry's id, so a resend never logs twice. */
      entryId: string;
      requirementId: string;
      performedOn: string;
      asRole: "main" | "assistant";
    };

export type OutboxKind = OutboxChange["kind"];

/** What the server gives back for each kind when it is sent. */
export type OutboxResultData = {
  approveRequest: BookingDecision;
  declineRequest: BookingDecision;
  logProcedure: null;
};

/** A change waiting on the device (IndexedDB, per user, wiped on logout). */
export type OutboxItem = {
  /** Made on the device; also the order (with createdAt). */
  id: string;
  createdAt: number;
  /** Shown in the waiting list / a failure, e.g. "Approve: Filling, Mon 10:00". NEVER a patient name or phone. */
  label: string;
  change: OutboxChange;
};

/** A waiting change the server refused when it was sent (e.g. the request's time passed). */
export type OutboxFailure = { item: OutboxItem; error: string; at: number };

/**
 * The answer of send():
 *  - sent: the server saved it now (data = the server's answer);
 *  - queued: no connection (or the server didn't answer): it waits on the device and is sent later;
 *  - failed: the server answered with an error (nothing queued; show the error as today).
 */
export type SendOutcome<T> = { status: "sent"; data: T } | { status: "queued" } | { status: "failed"; error: string };

/** What useOutbox() gives every screen. */
export type OutboxState = {
  /** Changes waiting on the device, oldest first. Screens use them to show the change already (e.g. "Approved", a logged procedure). */
  waiting: OutboxItem[];
  /** Waiting changes the server refused; shown by the engine until dismissed. */
  failures: OutboxFailure[];
  /** Everything waiting: `waiting.length` + the counts given with reportWaiting (e.g. patient edits). */
  waitingCount: number;
  /** Sends now when online; when offline (or the call fails to reach the server), queues it. */
  send: <K extends OutboxKind>(change: Extract<OutboxChange, { kind: K }>, label: string) => Promise<SendOutcome<OutboxResultData[K]>>;
  /** Changes waiting elsewhere (not in this queue), counted in the sign: e.g. reportWaiting("patients", 2). 0 clears. */
  reportWaiting: (source: string, count: number) => void;
  dismissFailure: (itemId: string) => void;
};

/** Sent on window after queued changes were sent (detail: OutboxSentDetail), so screens can reload. */
export const OUTBOX_SENT_EVENT = "studental-outbox-sent";
export type OutboxSentDetail = { items: OutboxItem[] };
