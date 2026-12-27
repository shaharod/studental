/**
 * Locking (encrypting) patient names and phones with my DATA KEY (Revision 4).
 *
 * The data key is random, made by my first device and held only in memory on my devices (each device keeps
 * its own locked copy of it: see lib/devices/device-crypto.ts). Each device locks a patient's name + phone
 * before sending it to the server, and unlocks what it downloads. The server only ever gets the locked text,
 * e.g. "v1.<random>.<gibberish>", and has no way to unlock it.
 *
 * How (standard browser crypto, Web Crypto API):
 *   - AES-256-GCM with the data key itself
 *   - each lock uses a fresh random 12-byte "iv" (never reuse one with the same key)
 *   - the patient's id is bound to the locked text ("additional data"): a locked text
 *     copied onto another patient fails to unlock
 *
 * Nothing in this file talks to the server.
 */

/** What gets locked for one patient. `updatedAt`: when it was last changed (ms), newest wins. */
export type PatientDetails = { name: string; phone: string; updatedAt: number };

const VERSION = "v1";
const IV_BYTES = 12;

const enc = new TextEncoder();
const dec = new TextDecoder();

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
