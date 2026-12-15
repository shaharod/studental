import { describe, expect, it, vi } from "vitest";
import { hashIp, ipHashKey } from "./client-ip";
import { decideGuard, type GuardDeps } from "./guard-core";

const ipKey = ipHashKey("secret");
const headers = new Headers({ "x-forwarded-for": "203.0.113.7" });
function deps(over: Partial<GuardDeps> = {}): GuardDeps {
  return {
    ipKey,
    rateHit: vi.fn(async () => true),
    turnstileOn: false,
    verifyHuman: vi.fn(async () => true),
    logError: vi.fn(),
    ...over,
  };
}

describe("decideGuard", () => {
  it("counts the try under the address's hash, never the address", async () => {
    const d = deps();
    expect(await decideGuard(headers, null, d)).toEqual({ ok: true });
    expect(d.rateHit).toHaveBeenCalledWith(hashIp("203.0.113.7", ipKey));
  });

  it("too many tries: stops before the human check", async () => {
    const d = deps({ rateHit: vi.fn(async () => false), turnstileOn: true });
    expect(await decideGuard(headers, "tok", d)).toEqual({ ok: false, reason: "too_many_tries" });
    expect(d.verifyHuman).not.toHaveBeenCalled();
  });

  it("database fault: fails closed and logs without the address", async () => {
    const d = deps({ rateHit: vi.fn(async () => Promise.reject(new Error("db down"))) });
    expect(await decideGuard(headers, null, d)).toEqual({ ok: false, reason: "too_many_tries" });
    expect(d.logError).toHaveBeenCalledOnce();
    expect(vi.mocked(d.logError).mock.calls[0][0]).not.toContain("203.0.113.7");
  });

  it("Turnstile off: no human check at all", async () => {
    const d = deps({ verifyHuman: vi.fn(async () => false) });
    expect(await decideGuard(headers, null, d)).toEqual({ ok: true });
    expect(d.verifyHuman).not.toHaveBeenCalled();
  });

  it("Turnstile on: passes the token and address; a failed check = not_human", async () => {
    const d = deps({ turnstileOn: true, verifyHuman: vi.fn(async () => false) });
    expect(await decideGuard(headers, "tok", d)).toEqual({ ok: false, reason: "not_human" });
    expect(d.verifyHuman).toHaveBeenCalledWith("tok", "203.0.113.7");
    const ok = deps({ turnstileOn: true });
    expect(await decideGuard(headers, "tok", ok)).toEqual({ ok: true });
  });

  it("no address known: the human check gets no address", async () => {
    const d = deps({ turnstileOn: true });
    await decideGuard(new Headers(), "tok", d);
    expect(d.verifyHuman).toHaveBeenCalledWith("tok", null);
  });
});
