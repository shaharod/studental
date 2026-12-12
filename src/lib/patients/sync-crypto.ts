/**
 * Locking (encrypting) patient names and phones with the owner's RECOVERY KEY (Revision 3).
 *
 * The recovery key is random, made on the owner's device and shown to them once
 * (e.g. "K7QM-2XPA-9RTW-…"). Each device that has it can lock a patient's name + phone
 * before sending it to the server, and unlock what it downloads. The server only ever
 * gets the locked text, e.g. "v1.<random>.<gibberish>", and has no way to unlock it.
 *
 * How (standard browser crypto, Web Crypto API):
 *   - the recovery key's bytes -> HKDF -> an AES-256-GCM key (the device can't export it)
 *   - each lock uses a fresh random 12-byte "iv" (never reuse one with the same key)
 *   - the patient's id is bound to the locked text ("additional data"): a locked text
 *     copied onto another patient fails to unlock
 *   - a "key check" (a known text, locked) tells a device whether a pasted key is right
 *
 * Nothing in this file talks to the server.
 */

/** What gets locked for one patient. `updatedAt`: when it was last changed (ms), newest wins. */
export type PatientDetails = { name: string; phone: string; updatedAt: number };

export type RecoveryKeyFormat = { recoveryKeyBytes: number; recoveryKeyAlphabet: string; recoveryKeyGroup: number };

const VERSION = "v1";
const HKDF_INFO = "studental patient details v1";
const KEY_CHECK_TEXT = "studental key check";
const KEY_CHECK_DATA = "key-check";
const IV_BYTES = 12;

const enc = new TextEncoder();
const dec = new TextDecoder();

// ---------------------------------------------------------------------------
// The recovery key as text: 5 bits per character, in dash-separated groups.
// ---------------------------------------------------------------------------

/** Number of characters for the key's bytes (rounded up to whole characters). */
function keyLength(f: RecoveryKeyFormat): number {
  return Math.ceil((f.recoveryKeyBytes * 8) / 5);
}

/** Bytes -> characters, `group` at a time with dashes ("ABCD-EFGH-…"). */
export function formatRecoveryKey(bytes: Uint8Array, f: RecoveryKeyFormat): string {
  let bits = 0;
  let value = 0;
  let out = "";
  for (const b of bytes) {
    value = (value << 8) | b;
    bits += 8;
    while (bits >= 5) {
      out += f.recoveryKeyAlphabet[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  if (bits > 0) out += f.recoveryKeyAlphabet[(value << (5 - bits)) & 31];
  return out.match(new RegExp(`.{1,${f.recoveryKeyGroup}}`, "g"))!.join("-");
}

/** A new random recovery key, as text. */
export function newRecoveryKey(f: RecoveryKeyFormat): string {
  return formatRecoveryKey(crypto.getRandomValues(new Uint8Array(f.recoveryKeyBytes)), f);
}

/**
 * Typed or pasted text -> the key's bytes, or null if it isn't a valid key.
 * Forgiving: ignores spaces, dashes and lower case.
 */
export function parseRecoveryKey(text: string, f: RecoveryKeyFormat): Uint8Array | null {
  const chars = text.toUpperCase().replace(/[\s-]/g, "");
  if (chars.length !== keyLength(f)) return null;
  const bytes = new Uint8Array(f.recoveryKeyBytes);
  let bits = 0;
  let value = 0;
  let i = 0;
  for (const ch of chars) {
    const v = f.recoveryKeyAlphabet.indexOf(ch);
    if (v < 0) return null;
    value = ((value << 5) | v) & 0xffff;
    bits += 5;
    if (bits >= 8) {
      if (i < bytes.length) bytes[i++] = (value >>> (bits - 8)) & 0xff;
      bits -= 8;
    }
  }
  return i === bytes.length ? bytes : null;
}

/** The last `n` characters of a key (dashes don't count), for "type the last 4 characters". */
export function lastChars(key: string, n: number): string {
  return key.replace(/-/g, "").slice(-n);
}

// ---------------------------------------------------------------------------
// Locking and unlocking
// ---------------------------------------------------------------------------

/** The lock-and-unlock key for these key bytes. It can't be read back out of the browser. */
export async function deriveLockKey(keyBytes: Uint8Array): Promise<CryptoKey> {
  const base = await crypto.subtle.importKey("raw", keyBytes as BufferSource, "HKDF", false, ["deriveKey"]);
  return crypto.subtle.deriveKey(
    { name: "HKDF", hash: "SHA-256", salt: new Uint8Array(32), info: enc.encode(HKDF_INFO) },
    base,
    { name: "AES-GCM", length: 256 },
    false,
    ["encrypt", "decrypt"],
  );
}

function toBase64(bytes: Uint8Array): string {
  let s = "";
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s);
}

function fromBase64(text: string): Uint8Array {
  return Uint8Array.from(atob(text), (c) => c.charCodeAt(0));
}

async function lockText(key: CryptoKey, text: string, boundTo: string): Promise<string> {
  const iv = crypto.getRandomValues(new Uint8Array(IV_BYTES));
  const sealed = await crypto.subtle.encrypt(
    { name: "AES-GCM", iv, additionalData: enc.encode(boundTo) },
    key,
    enc.encode(text),
  );
  return `${VERSION}.${toBase64(iv)}.${toBase64(new Uint8Array(sealed))}`;
}

/** Unlocks text made by lockText with the same key and `boundTo`; null if anything doesn't match. */
async function unlockText(key: CryptoKey, locked: string, boundTo: string): Promise<string | null> {
  const [version, iv, sealed] = locked.split(".");
  if (version !== VERSION || !iv || !sealed) return null;
  try {
    const plain = await crypto.subtle.decrypt(
      { name: "AES-GCM", iv: fromBase64(iv) as BufferSource, additionalData: enc.encode(boundTo) },
      key,
      fromBase64(sealed) as BufferSource,
    );
    return dec.decode(plain);
  } catch {
    return null; // wrong key, changed text, or a different patient
  }
}

/** Locks one patient's name + phone, bound to that patient. */
export function lockDetails(key: CryptoKey, patientId: string, details: PatientDetails): Promise<string> {
  return lockText(key, JSON.stringify(details), patientId);
}

/** Unlocks one patient's details; null if it can't (wrong key, wrong patient, damaged). */
export async function unlockDetails(key: CryptoKey, patientId: string, locked: string): Promise<PatientDetails | null> {
  const text = await unlockText(key, locked, patientId);
  if (text === null) return null;
  try {
    const d = JSON.parse(text) as Partial<PatientDetails>;
    if (typeof d.name !== "string" || typeof d.phone !== "string" || typeof d.updatedAt !== "number") return null;
    return { name: d.name, phone: d.phone, updatedAt: d.updatedAt };
  } catch {
    return null;
  }
}

/** The key check stored on the server when sync is turned on. */
export function makeKeyCheck(key: CryptoKey): Promise<string> {
  return lockText(key, KEY_CHECK_TEXT, KEY_CHECK_DATA);
}

/** Is this the key that made the key check? */
export async function isRightKey(key: CryptoKey, keyCheck: string): Promise<boolean> {
  return (await unlockText(key, keyCheck, KEY_CHECK_DATA)) === KEY_CHECK_TEXT;
}
