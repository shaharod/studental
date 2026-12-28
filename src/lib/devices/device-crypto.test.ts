import { describe, expect, it } from "vitest";
import { appConfig } from "@/config/app.config";
import { lockDetails, unlockDetails } from "@/lib/patients/sync-crypto";
import {
  boxSecret,
  checkCodeSeal,
  checkWrapTag,
  codeSeal,
  keyProof,
  newDataKey,
  newDeviceKeyPair,
  newDeviceSecret,
  newShortCode,
  openSecretBox,
  stretchCode,
  parseQrText,
  parseShortCode,
  publicKeyText,
  qrText,
  unwrapDataKey,
  wrapDataKey,
  wrapTag,
} from "./device-crypto";
import { QR_PREFIX } from "./types";

const f = appConfig.devices;
const U1 = "11111111-1111-4111-8111-111111111111";
const U2 = "22222222-2222-4222-8222-222222222222";
const REQ = "33333333-3333-4333-8333-333333333333";
const P1 = "44444444-4444-4444-8444-444444444444";

async function device() {
  const pair = await newDeviceKeyPair();
  return { pair, pub: await publicKeyText(pair.publicKey) };
}

describe("device key pair", () => {
  it("keeps the private key inside the browser", async () => {
    const { pair, pub } = await device();
    expect(pair.privateKey.extractable).toBe(false);
    await expect(crypto.subtle.exportKey("pkcs8", pair.privateKey)).rejects.toThrow();
    expect(pub).toMatch(/^[A-Za-z0-9_-]+$/);
    expect(pub.length).toBe(87); // 65 bytes, base64url without padding
  });
});

describe("wrapping the data key", () => {
  it("opens on the device it was wrapped for, and locks the same patient details", async () => {
    const d = await device();
    const dataKey = await newDataKey();
    const wrapped = await wrapDataKey({ dataKey, recipient: d.pub, userId: U1, keyVersion: 1 });
    expect(wrapped.startsWith("w1.")).toBe(true);
    expect(wrapped.length).toBeLessThanOrEqual(f.wrappedMaxChars);
    const opened = await unwrapDataKey({ wrapped, privateKey: d.pair.privateKey, publicKey: d.pub, userId: U1, keyVersion: 1 });
    expect(opened).not.toBeNull();
    const details = { name: "Lexie Grey", phone: "050-1234567", updatedAt: 1 };
    const locked = await lockDetails(dataKey, P1, details);
    expect(await unlockDetails(opened!, P1, locked)).toEqual(details);
  });

  it("a key opened on one device can be wrapped again for another (approving)", async () => {
    const a = await device();
    const b = await device();
    const dataKey = await newDataKey();
    const forA = await wrapDataKey({ dataKey, recipient: a.pub, userId: U1, keyVersion: 2 });
    const onA = await unwrapDataKey({ wrapped: forA, privateKey: a.pair.privateKey, publicKey: a.pub, userId: U1, keyVersion: 2 });
    const forB = await wrapDataKey({ dataKey: onA!, recipient: b.pub, userId: U1, keyVersion: 2 });
    const onB = await unwrapDataKey({ wrapped: forB, privateKey: b.pair.privateKey, publicKey: b.pub, userId: U1, keyVersion: 2 });
    const locked = await lockDetails(onB!, P1, { name: "Alex Karev", phone: "", updatedAt: 2 });
    expect((await unlockDetails(dataKey, P1, locked))?.name).toBe("Alex Karev");
  });

  it("does not open on another device, for another user or version, or when damaged", async () => {
    const a = await device();
    const b = await device();
    const dataKey = await newDataKey();
    const wrapped = await wrapDataKey({ dataKey, recipient: a.pub, userId: U1, keyVersion: 1 });
    const base = { wrapped, privateKey: a.pair.privateKey, publicKey: a.pub, userId: U1, keyVersion: 1 };
    expect(await unwrapDataKey({ ...base, privateKey: b.pair.privateKey, publicKey: b.pub })).toBeNull();
    expect(await unwrapDataKey({ ...base, userId: U2 })).toBeNull();
    expect(await unwrapDataKey({ ...base, keyVersion: 2 })).toBeNull();
    const parts = wrapped.split(".");
    const flipped = parts[3][0] === "A" ? "B" + parts[3].slice(1) : "A" + parts[3].slice(1);
    expect(await unwrapDataKey({ ...base, wrapped: [...parts.slice(0, 3), flipped].join(".") })).toBeNull();
    expect(await unwrapDataKey({ ...base, wrapped: "w2." + parts.slice(1).join(".") })).toBeNull();
    expect(await unwrapDataKey({ ...base, wrapped: "nonsense" })).toBeNull();
  });

  it("each wrap is different (fresh one-time key and iv)", async () => {
    const a = await device();
    const dataKey = await newDataKey();
    const w1 = await wrapDataKey({ dataKey, recipient: a.pub, userId: U1, keyVersion: 1 });
    const w2 = await wrapDataKey({ dataKey, recipient: a.pub, userId: U1, keyVersion: 1 });
    expect(w1).not.toBe(w2);
  });

  it("refuses a recipient that isn't a public key", async () => {
    await expect(wrapDataKey({ dataKey: await newDataKey(), recipient: "abc", userId: U1, keyVersion: 1 })).rejects.toThrow();
  });
});

describe("key proof", () => {
  it("is the same for the same key, user and version; different otherwise", async () => {
    const key = await newDataKey();
    const p = await keyProof(key, U1, 1);
    expect(p).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(await keyProof(key, U1, 1)).toBe(p);
    expect(await keyProof(await newDataKey(), U1, 1)).not.toBe(p);
    expect(await keyProof(key, U2, 1)).not.toBe(p);
    expect(await keyProof(key, U1, 2)).not.toBe(p);
  });

  it("is the same on another device that unwrapped the same key", async () => {
    const d = await device();
    const key = await newDataKey();
    const wrapped = await wrapDataKey({ dataKey: key, recipient: d.pub, userId: U1, keyVersion: 1 });
    const opened = await unwrapDataKey({ wrapped, privateKey: d.pair.privateKey, publicKey: d.pub, userId: U1, keyVersion: 1 });
    expect(await keyProof(opened!, U1, 1)).toBe(await keyProof(key, U1, 1));
  });
});

describe("short code (a random one-time secret)", () => {
  it("has the configured length and alphabet, and differs each time", () => {
    const codes = new Set<string>();
    for (let i = 0; i < 20; i++) {
      const code = newShortCode(f);
      expect(code.replace(/-/g, "")).toHaveLength(f.codeChars);
      expect([...code.replace(/-/g, "")].every((c) => f.codeAlphabet.includes(c))).toBe(true);
      codes.add(code);
    }
    expect(codes.size).toBe(20);
  });

  it("typing forgives spaces, dashes and lower case; refuses the wrong length or characters", () => {
    const code = newShortCode(f);
    const plain = code.replace(/-/g, "");
    expect(parseShortCode(plain.toLowerCase(), f)).toBe(code);
    expect(parseShortCode(` ${plain.slice(0, 3)} ${plain.slice(3)} `, f)).toBe(code);
    expect(parseShortCode(code, f)).toBe(code);
    expect(parseShortCode(plain.slice(1), f)).toBeNull();
    expect(parseShortCode("0" + plain.slice(1), f)).toBeNull(); // 0 is not in the alphabet
  });

  it("is stretched (slow on purpose) and seals the new device's key: a key the server swapped in fails", async () => {
    const real = (await device()).pub;
    const fake = (await device()).pub;
    const code = newShortCode(f);
    const iterations = 1000; // the real count (config) is slow on purpose; the maths is the same
    const key = await stretchCode({ code, userId: U1, publicKey: real, iterations });
    expect(key).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(await stretchCode({ code, userId: U1, publicKey: real, iterations })).toBe(key);
    expect(await stretchCode({ code, userId: U2, publicKey: real, iterations })).not.toBe(key); // salted with the user
    expect(await stretchCode({ code, userId: U1, publicKey: fake, iterations })).not.toBe(key); // and the device
    const seal = await codeSeal(key, real);
    expect(seal).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(await checkCodeSeal(key, real, seal)).toBe(true);
    expect(await checkCodeSeal(key, fake, seal)).toBe(false);
    const other = await stretchCode({ code: newShortCode(f), userId: U1, publicKey: real, iterations });
    expect(await checkCodeSeal(other, real, seal)).toBe(false);
    expect(await checkCodeSeal(key, real, null)).toBe(false);
  });
});

describe("QR text", () => {
  it("goes there and back, with the one-time secret", async () => {
    const { pub } = await device();
    const secret = newDeviceSecret(f.secretBytes);
    const text = qrText(REQ, pub, secret);
    expect(text.startsWith(QR_PREFIX)).toBe(true);
    expect(parseQrText(text)).toEqual({ requestId: REQ, publicKey: pub, secret });
  });

  it("refuses other QR codes", async () => {
    const { pub } = await device();
    const secret = newDeviceSecret(f.secretBytes);
    expect(parseQrText("https://example.com")).toBeNull();
    expect(parseQrText(`${QR_PREFIX}not-a-uuid:${pub}:${secret}`)).toBeNull();
    expect(parseQrText(`${QR_PREFIX}${REQ}:short:${secret}`)).toBeNull();
    expect(parseQrText(`${QR_PREFIX}${REQ}:${pub}`)).toBeNull(); // no secret
    expect(parseQrText(`studental-device:1:${REQ}:${pub}`)).toBeNull(); // the old kind
  });
});

describe("seals", () => {
  it("a device's secret box opens only with the same data key, user, device and version", async () => {
    const { pub } = await device();
    const other = (await device()).pub;
    const dataKey = await newDataKey();
    const secret = newDeviceSecret(f.secretBytes);
    const box = await boxSecret({ dataKey, secret, userId: U1, publicKey: pub, keyVersion: 3 });
    expect(box.startsWith("s1.")).toBe(true);
    expect(box.length).toBeLessThanOrEqual(f.wrappedMaxChars);
    expect(await openSecretBox({ dataKey, box, userId: U1, publicKey: pub, keyVersion: 3 })).toBe(secret);
    // A row the database made up (another key), or a box moved to another device / user / version: doesn't open.
    expect(await openSecretBox({ dataKey: await newDataKey(), box, userId: U1, publicKey: pub, keyVersion: 3 })).toBeNull();
    expect(await openSecretBox({ dataKey, box, userId: U1, publicKey: other, keyVersion: 3 })).toBeNull();
    expect(await openSecretBox({ dataKey, box, userId: U2, publicKey: pub, keyVersion: 3 })).toBeNull();
    expect(await openSecretBox({ dataKey, box, userId: U1, publicKey: pub, keyVersion: 4 })).toBeNull();
    expect(await openSecretBox({ dataKey, box: null, userId: U1, publicKey: pub, keyVersion: 3 })).toBeNull();
    expect(await openSecretBox({ dataKey, box: "s1.junk.junk", userId: U1, publicKey: pub, keyVersion: 3 })).toBeNull();
  });

  it("a wrapped key's tag checks only with the device's secret: a key someone else wrapped is refused", async () => {
    const d = await device();
    const secret = newDeviceSecret(f.secretBytes);
    const real = await wrapDataKey({ dataKey: await newDataKey(), recipient: d.pub, userId: U1, keyVersion: 2 });
    const tag = await wrapTag({ secret, userId: U1, publicKey: d.pub, keyVersion: 2, wrapped: real });
    expect(tag).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(await checkWrapTag({ secret, userId: U1, publicKey: d.pub, keyVersion: 2, wrapped: real, tag })).toBe(true);
    // The database swaps in a key it made (it can: the public key is public) but can't make the tag.
    const swapped = await wrapDataKey({ dataKey: await newDataKey(), recipient: d.pub, userId: U1, keyVersion: 2 });
    expect(await checkWrapTag({ secret, userId: U1, publicKey: d.pub, keyVersion: 2, wrapped: swapped, tag })).toBe(false);
    const guessed = await wrapTag({ secret: newDeviceSecret(f.secretBytes), userId: U1, publicKey: d.pub, keyVersion: 2, wrapped: swapped });
    expect(await checkWrapTag({ secret, userId: U1, publicKey: d.pub, keyVersion: 2, wrapped: swapped, tag: guessed })).toBe(false);
    expect(await checkWrapTag({ secret, userId: U1, publicKey: d.pub, keyVersion: 3, wrapped: real, tag })).toBe(false);
    expect(await checkWrapTag({ secret, userId: U1, publicKey: d.pub, keyVersion: 2, wrapped: real, tag: null })).toBe(false);
  });

  it("device secrets are random and the configured size", () => {
    const a = newDeviceSecret(f.secretBytes);
    expect(a).not.toBe(newDeviceSecret(f.secretBytes));
    expect(a.length).toBe(Math.ceil((f.secretBytes * 4) / 3));
  });
});
