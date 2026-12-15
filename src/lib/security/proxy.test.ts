/**
 * src/proxy.ts, its security part: every page gets a fresh CSP nonce, and public pages (a
 * patient's booking link) pass straight through: no login check, no idle logout, no cookies.
 */
import { NextRequest } from "next/server";
import { beforeAll, describe, expect, it, vi } from "vitest";
import { bookingRoute } from "@/lib/app-routes";

// Logged-in pages create the Supabase client; public pages must never get that far.
const createServerClient = vi.fn(() => {
  throw new Error("public page reached the login check");
});
vi.mock("@supabase/ssr", () => ({ createServerClient }));

let proxy: (r: NextRequest) => Promise<Response>;
beforeAll(async () => {
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "http://127.0.0.1:54321");
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY", "test-key");
  ({ proxy } = await import("@/proxy"));
});

function request(path: string, init: { action?: boolean } = {}) {
  const headers = new Headers({
    // A logged-in visitor whose idle time ran out long ago (both would matter on an app page).
    cookie: `sb-127-auth-token=whatever; sd_last_activity=1`,
  });
  if (init.action) headers.set("next-action", "abc");
  return new NextRequest(new URL(path, "http://localhost"), { headers, method: init.action ? "POST" : "GET" });
}

describe("proxy: public booking pages", () => {
  it.each([false, true])("pass straight through (server action: %s)", async (action) => {
    const res = await proxy(request(bookingRoute("some-token"), { action }));
    expect(createServerClient).not.toHaveBeenCalled();
    expect(res.status).toBe(200); // not a redirect to the login page
    expect(res.headers.get("location")).toBeNull();
    expect(res.headers.get("set-cookie")).toBeNull();
    expect(res.headers.get("content-security-policy")).toMatch(/script-src 'self' 'nonce-[^']+' 'strict-dynamic'/);
    expect(res.headers.get("cache-control")).toContain("no-store");
  });

  it("hands Next.js the same nonce it sends to the browser", async () => {
    const res = await proxy(request(bookingRoute("t")));
    const csp = res.headers.get("content-security-policy")!;
    const nonce = csp.match(/'nonce-([^']+)'/)![1];
    // NextResponse.next({ request: { headers } }) forwards request headers as x-middleware-request-*.
    expect(res.headers.get("x-middleware-request-x-nonce")).toBe(nonce);
    expect(res.headers.get("x-middleware-request-content-security-policy")).toBe(csp);
  });
});
