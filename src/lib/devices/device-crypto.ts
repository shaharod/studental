/**
 * Device keys (Revision 4): the browser crypto. STAND-IN: Tab A replaces the bodies (signatures stay).
 * Nothing in this file talks to the server.
 */
import type { PublicKeyText, WrappedKey } from "./types";

const TODO = (): never => {
  throw new Error("device-crypto: not built yet");
};

/** A new key pair for this device. The private key is NOT extractable (it can be stored in IndexedDB as a CryptoKey). */
export async function newDeviceKeyPair(): Promise<CryptoKeyPair> {
  return TODO();
}

/** The public key as text (raw P-256 point, base64url). */
export async function publicKeyText(publicKey: CryptoKey): Promise<PublicKeyText> {
  void publicKey;
  return TODO();
}

/** A new random data key (AES-256-GCM). Extractable ONLY so it can be wrapped for another device; never stored unwrapped. */
export async function newDataKey(): Promise<CryptoKey> {
  return TODO();
}

/**
 * Lock the data key for a device (ECDH with a fresh ephemeral key → HKDF-SHA256 → AES-GCM).
 * `userId` and `keyVersion` are bound as additional data: a wrapped key copied to another user or version fails to open.
 */
export async function wrapDataKey(o: { dataKey: CryptoKey; recipient: PublicKeyText; userId: string; keyVersion: number }): Promise<WrappedKey> {
  void o;
  return TODO();
}

/** Open the data key with this device's private key. null if it doesn't open (wrong device, user or version). */
export async function unwrapDataKey(o: { wrapped: WrappedKey; privateKey: CryptoKey; publicKey: PublicKeyText; userId: string; keyVersion: number }): Promise<CryptoKey | null> {
  void o;
  return TODO();
}

/** The short code for a public key (no camera): SHA-256 → first codeChars×5 bits → "ABCDE-FGHJK". */
export async function shortCode(publicKey: PublicKeyText): Promise<string> {
  void publicKey;
  return TODO();
}

/** Typed code → canonical form ("abcde fghjk" → "ABCDE-FGHJK"), or null if it can't be a code. */
export function parseShortCode(text: string): string | null {
  void text;
  return TODO();
}

/** QR text for a request, and back. */
export function qrText(requestId: string, publicKey: PublicKeyText): string {
  void requestId;
  void publicKey;
  return TODO();
}
export function parseQrText(text: string): { requestId: string; publicKey: PublicKeyText } | null {
  void text;
  return TODO();
}
