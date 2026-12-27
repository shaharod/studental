import { describe, expect, it } from "vitest";
import { appConfig } from "@/config/app.config";
import { lockDetails, unlockDetails } from "@/lib/patients/sync-crypto";
import {
  keyProof,
  newDataKey,
  newDeviceKeyPair,
  parseQrText,
  parseShortCode,
  publicKeyText,
  qrText,
  shortCode,
  unwrapDataKey,
  wrapDataKey,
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

describe("short code", () => {
  it("is the same for the same key, grouped, from the configured characters", async () => {
    const { pub } = await device();
    const code = await shortCode(pub, f);
    expect(await shortCode(pub, f)).toBe(code);
    const chars = code.replace(/-/g, "");
    expect(chars.length).toBe(f.codeChars);
    expect([...chars].every((c) => f.codeAlphabet.includes(c))).toBe(true);
    expect(code.split("-").slice(0, -1).every((g) => g.length === f.codeGroup)).toBe(true);
  });

  it("differs between keys", async () => {
    const codes = new Set<string>();
    for (let i = 0; i < 20; i++) codes.add(await shortCode((await device()).pub, f));
    expect(codes.size).toBe(20);
  });

  it("matches a known value (SHA-256 bits → alphabet)", async () => {
    // The hash bits are read 5 at a time from the top; check against a direct bit-string reading.
    const { pub } = await device();
    const raw = Uint8Array.from(atob(pub.replace(/-/g, "+").replace(/_/g, "/") + "="), (c) => c.charCodeAt(0));
    const hash = new Uint8Array(await crypto.subtle.digest("SHA-256", raw));
    const bits = [...hash].map((b) => b.toString(2).padStart(8, "0")).join("");
    let want = "";
    for (let i = 0; i < f.codeChars; i++) want += f.codeAlphabet[parseInt(bits.slice(i * 5, i * 5 + 5), 2)];
    expect((await shortCode(pub, f)).replace(/-/g, "")).toBe(want);
  });

  it("typing forgives spaces, dashes and lower case; refuses the wrong length or characters", async () => {
    const code = await shortCode((await device()).pub, f);
    const plain = code.replace(/-/g, "");
    expect(parseShortCode(plain.toLowerCase(), f)).toBe(code);
    expect(parseShortCode(` ${plain.slice(0, 3)} ${plain.slice(3)} `, f)).toBe(code);
    expect(parseShortCode(code, f)).toBe(code);
    expect(parseShortCode(plain.slice(1), f)).toBeNull();
    expect(parseShortCode("0" + plain.slice(1), f)).toBeNull(); // 0 is not in the alphabet
  });
});

describe("QR text", () => {
  it("goes there and back", async () => {
    const { pub } = await device();
    const text = qrText(REQ, pub);
    expect(text.startsWith(QR_PREFIX)).toBe(true);
    expect(parseQrText(text)).toEqual({ requestId: REQ, publicKey: pub });
  });

  it("refuses other QR codes", async () => {
    const { pub } = await device();
    expect(parseQrText("https://example.com")).toBeNull();
    expect(parseQrText(`${QR_PREFIX}not-a-uuid:${pub}`)).toBeNull();
    expect(parseQrText(`${QR_PREFIX}${REQ}:short`)).toBeNull();
    expect(parseQrText(`studental-device:2:${REQ}:${pub}`)).toBeNull();
  });
});
