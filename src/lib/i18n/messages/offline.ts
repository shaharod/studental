/**
 * Texts: offline (the Offline bar, "Needs internet", changes waiting on the device). English is the
 * source; Hebrew has exactly the same keys (see ../types.ts).
 */
import type { HebrewOf } from "../types";

export const en = {
  /** On anything that needs the server while there is no connection. */
  needsInternet: "Needs internet",
  /** A disabled button's tooltip while offline: "Save (Needs internet)". */
  needsInternetFor: (label: string) => `${label} (Needs internet)`,
  /** Data the device never saved (e.g. a calendar week not opened while online). */
  notSavedOffline: "Not saved on this device.",
  /** A change saved on the device, sent by itself when back online. */
  savedWillSend: "Saved on this device. It will be sent when you're back online.",
  /** The sign while changes wait on the device. */
  waitingToSend: (count: number) => (count === 1 ? "1 change waiting to send" : `${count} changes waiting to send`),
  /** A waiting change the server refused (shown with the server's reason). */
  couldNotSend: "Couldn't be saved",
  /** Logging out would delete changes not sent yet. */
  logoutLosesChanges: (count: number) =>
    count === 1
      ? "1 change not sent yet. Logging out deletes it. Log out anyway?"
      : `${count} changes not sent yet. Logging out deletes them. Log out anyway?`,
  /** The small grey tag on a change still waiting on the device. */
  waitingTag: "Waiting to send",
  /** The bar: "Offline" / "Offline, last updated 10:32". */
  offline: "Offline",
  offlineUpdated: (when: string) => `Offline, last updated ${when}`,
};

export const he: HebrewOf<typeof en> = {
  needsInternet: "נדרש חיבור לאינטרנט",
  needsInternetFor: (label: string) => `${label} (נדרש חיבור לאינטרנט)`,
  notSavedOffline: "לא נשמר במכשיר הזה.",
  savedWillSend: "נשמר במכשיר הזה. יישלח כשהחיבור יחזור.",
  waitingToSend: (count: number) => (count === 1 ? "שינוי אחד ממתין לשליחה" : `${count} שינויים ממתינים לשליחה`),
  couldNotSend: "לא נשמר",
  logoutLosesChanges: (count: number) =>
    count === 1
      ? "שינוי אחד עוד לא נשלח. ההתנתקות תמחק אותו. להתנתק בכל זאת?"
      : `${count} שינויים עוד לא נשלחו. ההתנתקות תמחק אותם. להתנתק בכל זאת?`,
  waitingTag: "ממתין לשליחה",
  offline: "אין חיבור",
  offlineUpdated: (when: string) => `אין חיבור, עודכן לאחרונה ${when}`,
};
