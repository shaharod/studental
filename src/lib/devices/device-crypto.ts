/**
 * Device keys (Revision 4): the browser crypto. Nothing in this file talks to the server.
 *
 * - Each device has a KEY PAIR (ECDH P-256). The private half can't be exported from the browser.
 * - The DATA KEY (AES-256-GCM) locks patient names + phones (see src/lib/patients/sync-crypto.ts).
 * - "Wrapping" locks the data key for one device: only that device's private key opens it.
 *   How: a fresh one-time key pair + the device's public key → a shared secret (ECDH) → HKDF-SHA256
 *   → an AES-GCM key that locks the data key. The one-time public key travels with the result.
 * - SEALS (step 3): each device has a random secret S. Its row keeps S boxed with the data key (a row whose
 *   box doesn't open was not written by one of my devices = an unknown device) and a TAG = HMAC(S, wrapped key):
 *   a device refuses a wrapped key whose tag doesn't check (a key someone else made).
 * - A NEW device's QR carries a long one-time secret; the typed SHORT CODE is a short one-time secret (random).
 *   The database never sees either, so it can't fake the approval in either direction.
 */
import { QR_PREFIX, type PublicKeyText, type WrappedKey } from "./types";

/** How short codes look (from config `devices`: the screens pass their settings). */
export type CodeFormat = { codeChars: number; codeGroup: number; codeAlphabet: string };

const CURVE = { name: "ECDH", namedCurve: "P-256" } as const;
const WRAP_VERSION = "w1";
const HKDF_INFO = "studental data key v1";
const PROOF_INFO = "studental key proof v1";
const BOX_VERSION = "s1";
const TAG_INFO = "studental tag v1";
const CODE_SEAL_INFO = "studental request v1";
const IV_BYTES = 12;
const PUBLIC_KEY_BYTES = 65; // uncompressed P-256 point: 0x04 ‖ x ‖ y
const DATA_KEY_BYTES = 32;

const enc = new TextEncoder();

// ---------------------------------------------------------------------------
// base64url (no padding)
// ---------------------------------------------------------------------------

function toB64u(bytes: Uint8Array): string {
  let s = "";
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

/** null if it isn't base64url. */
function fromB64u(text: string): Uint8Array | null {
  if (!/^[A-Za-z0-9_-]*$/.test(text)) return null;
  try {
    const b64 = text.replace(/-/g, "+").replace(/_/g, "/");
    return Uint8Array.from(atob(b64 + "=".repeat((4 - (b64.length % 4)) % 4)), (c) => c.charCodeAt(0));
  } catch {
    return null;
  }
}

function concat(a: Uint8Array, b: Uint8Array): Uint8Array {
  const out = new Uint8Array(a.length + b.length);
  out.set(a);
  out.set(b, a.length);
  return out;
}

/** The raw public-key bytes, or null if the text isn't a P-256 point's shape. */
function publicKeyBytes(text: PublicKeyText): Uint8Array | null {
  const bytes = fromB64u(text);
  return bytes && bytes.length === PUBLIC_KEY_BYTES && bytes[0] === 4 ? bytes : null;
}

function importPublic(bytes: Uint8Array): Promise<CryptoKey> {
  return crypto.subtle.importKey("raw", bytes as BufferSource, CURVE, true, []);
}

/** ECDH secret → HKDF-SHA256 → the AES-GCM key that locks / opens the data key. */
async function wrappingKey(privateKey: CryptoKey, otherPublic: CryptoKey, salt: Uint8Array): Promise<CryptoKey> {
  const secret = await crypto.subtle.deriveBits({ name: "ECDH", public: otherPublic }, privateKey, 256);
  const base = await crypto.subtle.importKey("raw", secret, "HKDF", false, ["deriveKey"]);
  return crypto.subtle.deriveKey(
    { name: "HKDF", hash: "SHA-256", salt: salt as BufferSource, info: enc.encode(HKDF_INFO) },
    base,
    { name: "AES-GCM", length: 256 },
    false,
    ["encrypt", "decrypt"],
  );
}

const boundData = (userId: string, keyVersion: number) => enc.encode(`${userId}:${keyVersion}`);

function importDataKey(raw: Uint8Array): Promise<CryptoKey> {
  // Extractable only so this device can wrap it for a device it approves.
  return crypto.subtle.importKey("raw", raw as BufferSource, { name: "AES-GCM" }, true, ["encrypt", "decrypt"]);
}

// ---------------------------------------------------------------------------
// Key pair, data key, wrapping
// ---------------------------------------------------------------------------

/** A new key pair for this device. The private key is NOT extractable (it can be stored in IndexedDB as a CryptoKey). */
export async function newDeviceKeyPair(): Promise<CryptoKeyPair> {
  return crypto.subtle.generateKey(CURVE, false, ["deriveBits"]);
}

/** The public key as text (raw P-256 point, base64url). */
export async function publicKeyText(publicKey: CryptoKey): Promise<PublicKeyText> {
  return toB64u(new Uint8Array(await crypto.subtle.exportKey("raw", publicKey)));
}

/** A new random data key (AES-256-GCM). Extractable ONLY so it can be wrapped for another device; never stored unwrapped. */
export async function newDataKey(): Promise<CryptoKey> {
  return importDataKey(crypto.getRandomValues(new Uint8Array(DATA_KEY_BYTES)));
}

/**
 * Lock the data key for a device (ECDH with a fresh ephemeral key → HKDF-SHA256 → AES-GCM).
 * `userId` and `keyVersion` are bound as additional data: a wrapped key copied to another user or version fails to open.
 */
export async function wrapDataKey(o: { dataKey: CryptoKey; recipient: PublicKeyText; userId: string; keyVersion: number }): Promise<WrappedKey> {
  const recipientBytes = publicKeyBytes(o.recipient);
  if (!recipientBytes) throw new Error("device-crypto: not a device public key");
  const recipient = await importPublic(recipientBytes);
  const eph = await crypto.subtle.generateKey(CURVE, true, ["deriveBits"]);
  const ephBytes = new Uint8Array(await crypto.subtle.exportKey("raw", eph.publicKey));
  const key = await wrappingKey(eph.privateKey, recipient, concat(ephBytes, recipientBytes));
  const iv = crypto.getRandomValues(new Uint8Array(IV_BYTES));
  const raw = new Uint8Array(await crypto.subtle.exportKey("raw", o.dataKey));
  const sealed = await crypto.subtle.encrypt(
    { name: "AES-GCM", iv, additionalData: boundData(o.userId, o.keyVersion) },
    key,
    raw,
  );
  raw.fill(0);
  return `${WRAP_VERSION}.${toB64u(ephBytes)}.${toB64u(iv)}.${toB64u(new Uint8Array(sealed))}`;
}

/** Open the data key with this device's private key. null if it doesn't open (wrong device, user or version). */
export async function unwrapDataKey(o: { wrapped: WrappedKey; privateKey: CryptoKey; publicKey: PublicKeyText; userId: string; keyVersion: number }): Promise<CryptoKey | null> {
  const parts = o.wrapped.split(".");
  if (parts.length !== 4 || parts[0] !== WRAP_VERSION) return null;
  const ephBytes = publicKeyBytes(parts[1]);
  const iv = fromB64u(parts[2]);
  const sealed = fromB64u(parts[3]);
  const myBytes = publicKeyBytes(o.publicKey);
  if (!ephBytes || !iv || iv.length !== IV_BYTES || !sealed || !myBytes) return null;
  try {
    const key = await wrappingKey(o.privateKey, await importPublic(ephBytes), concat(ephBytes, myBytes));
    const raw = new Uint8Array(
      await crypto.subtle.decrypt(
        { name: "AES-GCM", iv: iv as BufferSource, additionalData: boundData(o.userId, o.keyVersion) },
        key,
        sealed as BufferSource,
      ),
    );
    if (raw.length !== DATA_KEY_BYTES) return null;
    const dataKey = await importDataKey(raw);
    raw.fill(0);
    return dataKey;
  } catch {
    return null; // not for this device, user or version, or damaged
  }
}

/**
 * Proof that a device holds the data key, without showing it: HKDF-SHA256(raw data key,
 * salt = user id, info = "studental key proof v1:<version>") → 32 bytes, base64url. One-way.
 * The server keeps only its SHA-256 and refuses approving, rotating, saving or removing names
 * without it, so a password alone can't add a device of its own or wreck the data.
 */
export async function keyProof(dataKey: CryptoKey, userId: string, keyVersion: number): Promise<string> {
  const raw = new Uint8Array(await crypto.subtle.exportKey("raw", dataKey));
  const base = await crypto.subtle.importKey("raw", raw as BufferSource, "HKDF", false, ["deriveBits"]);
  raw.fill(0);
  const bits = await crypto.subtle.deriveBits(
    { name: "HKDF", hash: "SHA-256", salt: enc.encode(userId), info: enc.encode(`${PROOF_INFO}:${keyVersion}`) },
    base,
    256,
  );
  return toB64u(new Uint8Array(bits));
}

// ---------------------------------------------------------------------------
// Seals (step 3)
// ---------------------------------------------------------------------------

/** A new random device secret (bytes from config devices.secretBytes), base64url. */
export function newDeviceSecret(bytes: number): string {
  return toB64u(crypto.getRandomValues(new Uint8Array(bytes)));
}

async function hmacKey(secret: string, usage: "sign" | "verify"): Promise<CryptoKey> {
  return crypto.subtle.importKey("raw", enc.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, [usage]);
}

async function hmac(secret: string, message: string): Promise<string> {
  return toB64u(new Uint8Array(await crypto.subtle.sign("HMAC", await hmacKey(secret, "sign"), enc.encode(message))));
}

/** Constant-time check of an HMAC made by hmac(). */
async function hmacOk(secret: string, message: string, tag: string | null | undefined): Promise<boolean> {
  const bytes = tag ? fromB64u(tag) : null;
  if (!bytes || bytes.length !== 32) return false;
  return crypto.subtle.verify("HMAC", await hmacKey(secret, "verify"), bytes as BufferSource, enc.encode(message));
}

const boxData = (userId: string, publicKey: PublicKeyText, keyVersion: number) => enc.encode(`box:${userId}:${publicKey}:${keyVersion}`);

/** A device's secret locked with the data key, bound to the user, the device's public key and the key version: "s1.<iv>.<sealed>". */
export async function boxSecret(o: { dataKey: CryptoKey; secret: string; userId: string; publicKey: PublicKeyText; keyVersion: number }): Promise<string> {
  const iv = crypto.getRandomValues(new Uint8Array(IV_BYTES));
  const sealed = await crypto.subtle.encrypt(
    { name: "AES-GCM", iv, additionalData: boxData(o.userId, o.publicKey, o.keyVersion) },
    o.dataKey,
    enc.encode(o.secret),
  );
  return `${BOX_VERSION}.${toB64u(iv)}.${toB64u(new Uint8Array(sealed))}`;
}

/** Open a device's secret box. null = not made with this data key for this device and version (an unknown device). */
export async function openSecretBox(o: { dataKey: CryptoKey; box: string | null | undefined; userId: string; publicKey: PublicKeyText; keyVersion: number }): Promise<string | null> {
  const parts = (o.box ?? "").split(".");
  if (parts.length !== 3 || parts[0] !== BOX_VERSION) return null;
  const iv = fromB64u(parts[1]);
  const sealed = fromB64u(parts[2]);
  if (!iv || iv.length !== IV_BYTES || !sealed) return null;
  try {
    const plain = await crypto.subtle.decrypt(
      { name: "AES-GCM", iv: iv as BufferSource, additionalData: boxData(o.userId, o.publicKey, o.keyVersion) },
      o.dataKey,
      sealed as BufferSource,
    );
    return new TextDecoder().decode(plain);
  } catch {
    return null;
  }
}

const tagMessage = (o: { userId: string; publicKey: PublicKeyText; keyVersion: number; wrapped: WrappedKey }) =>
  `${TAG_INFO}:${o.userId}:${o.publicKey}:${o.keyVersion}:${o.wrapped}`;

/** The tag of a wrapped key for one device: HMAC(device secret, user, public key, version, wrapped). 43 characters. */
export function wrapTag(o: { secret: string; userId: string; publicKey: PublicKeyText; keyVersion: number; wrapped: WrappedKey }): Promise<string> {
  return hmac(o.secret, tagMessage(o));
}

/** Was this wrapped key tagged with this device's secret? (A key someone without my devices made fails.) */
export function checkWrapTag(o: { secret: string; userId: string; publicKey: PublicKeyText; keyVersion: number; wrapped: WrappedKey; tag: string | null | undefined }): Promise<boolean> {
  return hmacOk(o.secret, tagMessage(o), o.tag);
}

/**
 * The typed code, stretched: PBKDF2-SHA256(code, salt = user + the new device's public key, `iterations` from config
 * devices.codeIterations) → 32 bytes, base64url. Each guess costs that much work, so the short code can't be found
 * from what the database keeps within the request's few minutes (see the step 3 security review). Used as the secret
 * for the request seal and for the approved key's tag.
 */
export async function stretchCode(o: { code: string; userId: string; publicKey: PublicKeyText; iterations: number }): Promise<string> {
  const base = await crypto.subtle.importKey("raw", enc.encode(o.code), "PBKDF2", false, ["deriveBits"]);
  const bits = await crypto.subtle.deriveBits(
    { name: "PBKDF2", hash: "SHA-256", salt: enc.encode(`${CODE_SEAL_INFO}:${o.userId}:${o.publicKey}`), iterations: o.iterations },
    base,
    256,
  );
  return toB64u(new Uint8Array(bits));
}

/** The new device's seal of its public key with the stretched code (the approver checks the key the server gives it). */
export function codeSeal(codeKey: string, publicKey: PublicKeyText): Promise<string> {
  return hmac(codeKey, `${CODE_SEAL_INFO}:${publicKey}`);
}
export function checkCodeSeal(codeKey: string, publicKey: PublicKeyText, seal: string | null | undefined): Promise<boolean> {
  return hmacOk(codeKey, `${CODE_SEAL_INFO}:${publicKey}`, seal);
}

/** A random short code (no camera): codeChars characters from codeAlphabet, grouped. A one-time secret. */
export function newShortCode(f: CodeFormat): string {
  const bytes = crypto.getRandomValues(new Uint8Array(f.codeChars));
  // The alphabet has 32 characters: 5 random bits each, no bias.
  return group([...bytes].map((b) => f.codeAlphabet[b & 31]).join(""), f.codeGroup);
}

// ---------------------------------------------------------------------------
// Short code format and QR text
// ---------------------------------------------------------------------------

function group(chars: string, size: number): string {
  return chars.match(new RegExp(`.{1,${size}}`, "g"))!.join("-");
}

/** Typed code → canonical form ("abcde fghjk" → "ABCDE-FGHJK"), or null if it can't be a code. */
export function parseShortCode(text: string, f: CodeFormat): string | null {
  const chars = text.toUpperCase().replace(/[\s-]/g, "");
  if (chars.length !== f.codeChars) return null;
  if (![...chars].every((c) => f.codeAlphabet.includes(c))) return null;
  return group(chars, f.codeGroup);
}

/** QR text for a request (with the new device's one-time secret), and back. */
export function qrText(requestId: string, publicKey: PublicKeyText, secret: string): string {
  return `${QR_PREFIX}${requestId}:${publicKey}:${secret}`;
}
export function parseQrText(text: string): { requestId: string; publicKey: PublicKeyText; secret: string } | null {
  const t = text.trim();
  if (!t.startsWith(QR_PREFIX)) return null;
  const m = /^([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}):([A-Za-z0-9_-]+):([A-Za-z0-9_-]{22,})$/i.exec(t.slice(QR_PREFIX.length));
  if (!m || !publicKeyBytes(m[2])) return null;
  return { requestId: m[1].toLowerCase(), publicKey: m[2], secret: m[3] };
}
