"use server";
/**
 * Device keys (Revision 4): server actions. STAND-IN: Tab A replaces the bodies (signatures stay).
 *
 * PRIVACY: these only ever receive PUBLIC keys and WRAPPED (locked) data keys / locked details.
 * The server can't open any of them.
 */
import type { ActionResult } from "@/lib/calendar/types";
import type { DeviceRequest, MyDevice, PublicKeyText, ThisDeviceState, WrappedKey } from "@/lib/devices/types";

const NOT_BUILT = { ok: false as const, error: "Not built yet." };

/** What the server knows about the device with this public key (see ThisDeviceState). Also updates "last used". */
export async function getThisDevice(publicKey: PublicKeyText): Promise<ActionResult<ThisDeviceState>> {
  void publicKey;
  return NOT_BUILT;
}

/** First device only (I have no devices): register this device with the data key it made and wrapped for itself (version 1). */
export async function registerFirstDevice(o: { publicKey: PublicKeyText; name: string; wrapped: WrappedKey }): Promise<ActionResult<{ deviceId: string }>> {
  void o;
  return NOT_BUILT;
}

/** New device: ask to be added. Returns the request id (for the QR code) and when it expires. Replaces my earlier open request for the same key. */
export async function requestDeviceApproval(o: { publicKey: PublicKeyText; name: string }): Promise<ActionResult<{ requestId: string; expiresAt: string }>> {
  void o;
  return NOT_BUILT;
}

/** Approving device: my open requests (to find one by short code, or to show what's waiting). */
export async function listDeviceRequests(): Promise<ActionResult<DeviceRequest[]>> {
  return NOT_BUILT;
}

/**
 * Approving device: add the requesting device, with the data key wrapped for its public key (current version).
 * The server checks `publicKey` equals the request's key. Writes the "new device added" notice + push + email.
 */
export async function approveDevice(o: { requestId: string; publicKey: PublicKeyText; wrapped: WrappedKey; keyVersion: number }): Promise<ActionResult> {
  void o;
  return NOT_BUILT;
}

/** My devices, for the device list. */
export async function listMyDevices(): Promise<ActionResult<MyDevice[]>> {
  return NOT_BUILT;
}

/** Rename one of my devices. */
export async function renameDevice(o: { deviceId: string; name: string }): Promise<ActionResult> {
  void o;
  return NOT_BUILT;
}

/**
 * Remove a (lost) device and change the data key, all at once: the new version's wrapped key for EVERY remaining
 * device and ALL my patients' details re-locked with the new key. Refused if the version moved on or a device/row is missing.
 */
export async function removeDeviceAndRotate(o: {
  deviceId: string;
  newKeyVersion: number;
  wrapped: { deviceId: string; wrapped: WrappedKey }[];
  details: { patientId: string; locked: string }[];
}): Promise<ActionResult> {
  void o;
  return NOT_BUILT;
}

/** This device leaves (Log Out & Forget This Device): removes its own row, no key change. */
export async function forgetThisDevice(publicKey: PublicKeyText): Promise<ActionResult> {
  void publicKey;
  return NOT_BUILT;
}
