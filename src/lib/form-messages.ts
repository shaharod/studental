/**
 * Form messages used on both sides (browser forms and server checks).
 * A plain module (not "use client"), so server code can import the text itself.
 *
 * HE stage: the texts now live in the catalog (src/lib/i18n/messages/offline.ts and common.ts).
 * Use `t.offline.*` / `t.common.requiredMissing` (useT() in the browser, getT() on the server).
 * These English-only exports stay until every caller has moved, then they go.
 */
import { en as common } from "./i18n/messages/common";
import { en as offline } from "./i18n/messages/offline";

/** @deprecated use t.common.requiredMissing */
export const REQUIRED_MISSING = common.requiredMissing;

/** @deprecated use t.offline.needsInternet */
export const NEEDS_INTERNET = offline.needsInternet;

/** @deprecated use t.offline.notSavedOffline */
export const NOT_SAVED_OFFLINE = offline.notSavedOffline;

/** @deprecated use t.offline.savedWillSend */
export const SAVED_WILL_SEND = offline.savedWillSend;

/** @deprecated use t.offline.waitingToSend(count) */
export const waitingToSend = offline.waitingToSend;

/** @deprecated use t.offline.couldNotSend */
export const COULD_NOT_SEND = offline.couldNotSend;

/** @deprecated use t.offline.logoutLosesChanges(count) */
export const logoutLosesChanges = offline.logoutLosesChanges;

/** @deprecated use t.offline.waitingTag */
export const WAITING_TO_SEND = offline.waitingTag;
