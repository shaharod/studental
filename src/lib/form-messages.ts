/**
 * Form messages used on both sides (browser forms and server checks).
 * A plain module (not "use client"), so server code can import the text itself.
 */

/** Shown when a save is blocked because a mandatory field (red "*", framed red) is empty. */
export const REQUIRED_MISSING = "Please fill in all required fields.";
