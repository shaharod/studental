/**
 * Offline (O1): shared shapes. Contract: docs/offline-contract.md (only offline-lead changes this file).
 */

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
  timeZone: string;
  weekStart: number;
};
