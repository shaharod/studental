/**
 * Who is knocking (for limits on repeated tries): the visitor's IP address, turned into a
 * keyed hash, so the database never stores an address, only a value that can't be reversed or
 * matched against a list of addresses without the server's secret.
 *
 * Pure functions (Node's crypto only), tested in client-ip.test.ts.
 */
import { createHmac, hkdfSync } from "node:crypto";

/** The label that makes this key different from any other key made from the same secret. */
export const IP_HASH_KEY_LABEL = "studental/booking-ip-hash";

/**
 * The visitor's address from the request headers. On Vercel, x-forwarded-for is written by
 * Vercel itself (a visitor's own value is replaced), its first entry is the visitor.
 * Unknown (local tools with no header) = "unknown": they share one bucket.
 */
export function clientIp(headers: Headers): string {
  const forwarded = headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  const ip = forwarded || headers.get("x-real-ip")?.trim();
  return ip ? normalizeIp(ip) : "unknown";
}

/**
 * IPv4 as is. IPv6: only its first half (the /64 network). One home or phone gets a whole /64,
 * so counting single IPv6 addresses would let one visitor try endlessly.
 */
export function normalizeIp(raw: string): string {
  const ip = raw.replace(/^\[|\]$/g, "").replace(/%.*$/, "").toLowerCase();
  const mapped = ip.match(/^::ffff:(\d+\.\d+\.\d+\.\d+)$/);
  if (mapped) return mapped[1];
  if (!ip.includes(":")) return ip;
  const [head, tail = ""] = ip.split("::");
  const left = head ? head.split(":") : [];
  const right = ip.includes("::") && tail ? tail.split(":") : [];
  const groups = ip.includes("::") ? [...left, ...Array(8 - left.length - right.length).fill("0"), ...right] : left;
  return `${groups.slice(0, 4).map((g) => parseInt(g || "0", 16).toString(16)).join(":")}::/64`;
}

/** A 32-byte key for the hash, made from a server secret (HKDF-SHA256). */
export function ipHashKey(serverSecret: string): Buffer {
  return Buffer.from(hkdfSync("sha256", serverSecret, "", IP_HASH_KEY_LABEL, 32));
}

/** HMAC-SHA256 of the address, as hex. Same address + same key = same value. */
export function hashIp(ip: string, key: Buffer): string {
  return createHmac("sha256", key).update(ip, "utf8").digest("hex");
}
