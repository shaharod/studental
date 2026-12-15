import { describe, expect, it } from "vitest";
import { clientIp, hashIp, ipHashKey, normalizeIp } from "./client-ip";

describe("clientIp", () => {
  it("takes the first x-forwarded-for entry, then x-real-ip, else 'unknown'", () => {
    expect(clientIp(new Headers({ "x-forwarded-for": "203.0.113.7, 10.0.0.1" }))).toBe("203.0.113.7");
    expect(clientIp(new Headers({ "x-real-ip": "198.51.100.2" }))).toBe("198.51.100.2");
    expect(clientIp(new Headers())).toBe("unknown");
  });
});

describe("normalizeIp", () => {
  it("keeps IPv4, unwraps IPv4-mapped IPv6", () => {
    expect(normalizeIp("203.0.113.7")).toBe("203.0.113.7");
    expect(normalizeIp("::ffff:203.0.113.7")).toBe("203.0.113.7");
  });
  it("IPv6: one bucket per /64 network, however it is written", () => {
    const a = normalizeIp("2001:db8:aa:bb:1:2:3:4");
    expect(a).toBe("2001:db8:aa:bb::/64");
    expect(normalizeIp("2001:0DB8:00aa:00bb:ffff::1")).toBe(a);
    expect(normalizeIp("[2001:db8:aa:bb::9]")).toBe(a);
    expect(normalizeIp("2001:db8::1")).toBe("2001:db8:0:0::/64");
    expect(normalizeIp("::1")).toBe("0:0:0:0::/64");
  });
});

describe("hashIp", () => {
  const key = ipHashKey("server-secret");
  it("same address + key = same hash; never the address itself", () => {
    expect(hashIp("203.0.113.7", key)).toBe(hashIp("203.0.113.7", key));
    expect(hashIp("203.0.113.7", key)).toMatch(/^[0-9a-f]{64}$/);
    expect(hashIp("203.0.113.7", key)).not.toContain("203");
  });
  it("another address or another secret gives another hash", () => {
    expect(hashIp("203.0.113.8", key)).not.toBe(hashIp("203.0.113.7", key));
    expect(hashIp("203.0.113.7", ipHashKey("other-secret"))).not.toBe(hashIp("203.0.113.7", key));
  });
  it("the key is not the secret", () => {
    expect(ipHashKey("server-secret").toString("utf8")).not.toContain("server-secret");
    expect(ipHashKey("server-secret")).toHaveLength(32);
  });
});
