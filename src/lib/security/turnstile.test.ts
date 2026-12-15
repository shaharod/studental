import { describe, expect, it, vi } from "vitest";
import { appConfig } from "@/config/app.config";
import { TURNSTILE_ACTION, TURNSTILE_TOKEN_MAX_LENGTH, verifyTurnstile } from "./turnstile";

const { verifyUrl, verifyTimeoutMs: timeoutMs } = appConfig.security.turnstile;
const answer = (body: unknown, ok = true) => vi.fn(async () => new Response(JSON.stringify(body), { status: ok ? 200 : 500 }));
const base = { secret: "s3cret", ip: "203.0.113.7", verifyUrl, timeoutMs };

describe("verifyTurnstile", () => {
  it("asks Cloudflare with the secret, token and address; true when genuine and for our action", async () => {
    const fetchFn = answer({ success: true, action: TURNSTILE_ACTION });
    expect(await verifyTurnstile({ ...base, token: "tok", fetchFn })).toBe(true);
    const [url, init] = fetchFn.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe(verifyUrl);
    const sent = init.body as URLSearchParams;
    expect([sent.get("secret"), sent.get("response"), sent.get("remoteip")]).toEqual(["s3cret", "tok", "203.0.113.7"]);
  });

  it("false: not genuine, another action, server error, bad JSON, timeout", async () => {
    expect(await verifyTurnstile({ ...base, token: "t", fetchFn: answer({ success: false }) })).toBe(false);
    expect(await verifyTurnstile({ ...base, token: "t", fetchFn: answer({ success: true, action: "login" }) })).toBe(false);
    expect(await verifyTurnstile({ ...base, token: "t", fetchFn: answer({ success: true, action: TURNSTILE_ACTION }, false) })).toBe(false);
    expect(await verifyTurnstile({ ...base, token: "t", fetchFn: vi.fn(async () => new Response("nope")) })).toBe(false);
    const hang = vi.fn((_u: string, init: RequestInit) => new Promise<Response>((_r, reject) => init.signal!.addEventListener("abort", () => reject(new Error("aborted")))));
    expect(await verifyTurnstile({ ...base, timeoutMs: 20, token: "t", fetchFn: hang as unknown as typeof fetch })).toBe(false);
  });

  it("Cloudflare's test keys: no action, but flagged as a testing-key result", async () => {
    const testing = answer({ success: true, metadata: { result_with_testing_key: true } });
    expect(await verifyTurnstile({ ...base, token: "t", fetchFn: testing })).toBe(true);
    expect(await verifyTurnstile({ ...base, token: "t", fetchFn: answer({ success: true }) })).toBe(false);
    expect(await verifyTurnstile({ ...base, token: "t", fetchFn: answer({ success: false, metadata: { result_with_testing_key: true } }) })).toBe(false);
  });

  it("false without asking: no token, an oversized token, no secret", async () => {
    const fetchFn = answer({ success: true, action: TURNSTILE_ACTION });
    expect(await verifyTurnstile({ ...base, token: null, fetchFn })).toBe(false);
    expect(await verifyTurnstile({ ...base, token: "x".repeat(TURNSTILE_TOKEN_MAX_LENGTH + 1), fetchFn })).toBe(false);
    expect(await verifyTurnstile({ ...base, secret: "", token: "t", fetchFn })).toBe(false);
    expect(fetchFn).not.toHaveBeenCalled();
  });
});
