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
