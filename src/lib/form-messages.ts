/**
 * Form messages used on both sides (browser forms and server checks).
 * A plain module (not "use client"), so server code can import the text itself.
 */

/** Shown when a save is blocked because a mandatory field (red "*", framed red) is empty. */
export const REQUIRED_MISSING = "Please fill in all required fields.";

/** Offline (O1): shown on anything that needs the server while there is no connection. */
export const NEEDS_INTERNET = "Needs internet";

/** Offline (O1): data the device never saved (e.g. a calendar week not opened while online). */
export const NOT_SAVED_OFFLINE = "Not saved on this device.";

/** Offline changes (O2): a change saved on the device, sent by itself when back online. */
export const SAVED_WILL_SEND = "Saved on this device. It will be sent when you're back online.";

/** Offline changes (O2): the sign while changes wait on the device. */
export function waitingToSend(count: number): string {
  return count === 1 ? "1 change waiting to send" : `${count} changes waiting to send`;
}

/** Offline changes (O2): a waiting change the server refused (shown with the server's reason). */
export const COULD_NOT_SEND = "Couldn't be saved";

/** Offline changes (O2): logging out would delete changes not sent yet. */
export function logoutLosesChanges(count: number): string {
  return `${waitingToSend(count).replace("waiting to send", "not sent yet")}. Logging out deletes ${count === 1 ? "it" : "them"}. Log out anyway?`;
}

/** Offline changes (O2): the small grey tag on a change still waiting on the device. */
export const WAITING_TO_SEND = "Waiting to send";
