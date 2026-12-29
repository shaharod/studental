/**
 * Device keys (Revision 4): shared types between the browser crypto, the server actions and the screens.
 *
 * - The user's DATA KEY (AES-256-GCM) locks patient names + phones. Nobody ever sees it.
 * - Each device has its own KEY PAIR (ECDH P-256). The private half stays in the browser and can't be exported.
 * - The server keeps one copy of the data key per device, "wrapped" (locked) with that device's public key.
 *   The server can't open any of them.
 */

/** A device's public key: the raw uncompressed P-256 point (65 bytes), base64url without padding. */
export type PublicKeyText = string;

/** The data key locked for one device: "w1.<ephemeral public key>.<iv>.<sealed>", base64url parts. */
export type WrappedKey = string;

/** One of my devices, as the device list shows it. */
export type MyDevice = {
  id: string;
  name: string; // e.g. "iPhone · Safari" (renamable)
  publicKey: PublicKeyText; // needed to wrap a new data key for it (removing another device)
  addedAt: string; // ISO time
  lastSeenAt: string; // ISO time
};

/** A waiting "Add This Device" request, as the approving device sees it. */
export type DeviceRequest = {
  id: string;
  name: string;
  publicKey: PublicKeyText;
  expiresAt: string; // ISO time
  /** HMAC(typed code, publicKey) made by the new device: the approver checks the key with it (internal; screens ignore it). */
  codeSeal: string | null;
};

/** What a device gets about itself from the server. */
export type ThisDeviceState =
  | { kind: "first" } // I have no devices yet: this one may set itself up
  // approved. secretBox / tag: the seals (null on a device from before step 3 that isn't sealed yet)
  | { kind: "known"; deviceId: string; keyVersion: number; wrapped: WrappedKey; secretBox: string | null; tag: string | null }
  | { kind: "unknown"; keyVersion: number } // I have devices, this one isn't one of them: needs approval (or Start Over)
  | { kind: "removed" }; // this device was removed from the list: wipe local names, log out

/** The QR code's text: "studental-device:2:<requestId>:<publicKey>:<one-time secret>". */
export const QR_PREFIX = "studental-device:2:";

/** savePatientDetails(rows, keyVersion) returns { ok: false, error: KEY_CHANGED_ERROR } when keyVersion isn't my current
 *  version (another device changed the data key): re-fetch this device's wrapped key and try again. */
export const KEY_CHANGED_ERROR = "key_changed";

/** A device row as the key engine needs it (to check seals and wrap a new key). */
export type DeviceKeyRow = { id: string; publicKey: PublicKeyText; keyVersion: number; wrapped: WrappedKey; secretBox: string | null; tag: string | null };
