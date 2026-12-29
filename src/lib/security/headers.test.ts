import { PWA_PATHS } from "@/lib/pwa/paths";
import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import { GET as offlinePage } from "@/app/pwa/offline/route";
import { appConfig } from "@/config/app.config";
import { OFFLINE_RETRY_HANDLER, baseSecurityHeaders, buildCsp, makeNonce, staticFilesCsp } from "./headers";

const directives = (csp: string) => new Map(csp.split("; ").map((d) => [d.split(" ")[0], d] as const));
const turnstileOrigin = new URL(appConfig.security.turnstile.scriptUrl).origin;

describe("buildCsp", () => {
  it("production: scripts only with the nonce, no eval, no framing, https only", () => {
    const d = directives(buildCsp({ nonce: "abc", isDev: false, localHttp: false, turnstileOrigin: null }));
    expect(d.get("script-src")).toBe("script-src 'self' 'nonce-abc' 'strict-dynamic'");
    expect(d.get("frame-ancestors")).toBe("frame-ancestors 'none'");
    expect(d.get("frame-src")).toBe("frame-src 'none'");
    expect(d.get("object-src")).toBe("object-src 'none'");
    expect(d.get("connect-src")).toBe("connect-src 'self'");
    expect(d.has("upgrade-insecure-requests")).toBe(true);
    expect(d.get("script-src")).not.toContain("unsafe-inline");
  });

  it("dev: eval and the hot-reload socket allowed, no https upgrade (phone testing over http)", () => {
    const d = directives(buildCsp({ nonce: "abc", isDev: true, localHttp: false, turnstileOrigin: null }));
    expect(d.get("script-src")).toContain("'unsafe-eval'");
    expect(d.get("connect-src")).toContain("ws:");
    expect(d.has("upgrade-insecure-requests")).toBe(false);
  });

  it("a built app on http://localhost: no https upgrade (Safari-type browsers would load nothing)", () => {
    const d = directives(buildCsp({ nonce: "abc", isDev: false, localHttp: true, turnstileOrigin: null }));
    expect(d.has("upgrade-insecure-requests")).toBe(false);
  });

  it("Turnstile: its origin for scripts and its frame, only when asked", () => {
    const d = directives(buildCsp({ nonce: "abc", isDev: false, localHttp: false, turnstileOrigin }));
    expect(d.get("script-src")).toContain(turnstileOrigin);
    expect(d.get("frame-src")).toBe(`frame-src ${turnstileOrigin}`);
  });
});

describe("staticFilesCsp", () => {
  it("allows exactly the offline page's button handler, by hash", () => {
    const hash = createHash("sha256").update(OFFLINE_RETRY_HANDLER).digest("base64");
    expect(staticFilesCsp()).toContain(`'unsafe-hashes' 'sha256-${hash}'`);
    expect(staticFilesCsp()).not.toContain("'unsafe-inline' 'unsafe");
    expect(directives(staticFilesCsp()).get("script-src")).not.toContain("unsafe-inline");
  });

  it("the offline page's handler is still exactly the hashed one", async () => {
    const html = await offlinePage().text();
    const handlers = [...html.matchAll(/\son\w+="([^"]*)"/g)].map((m) => m[1]);
    expect(handlers).toEqual([OFFLINE_RETRY_HANDLER]);
    // No inline script: only the plain pages' own same-origin script file (it picks the language).
    const scripts = [...html.matchAll(/<script([^>]*)>([\s\S]*?)<\/script>/gi)];
    expect(scripts.map((m) => m[1].trim())).toEqual([`src="${PWA_PATHS.notSavedScript}"`]);
    expect(scripts.every((m) => m[2].trim() === "")).toBe(true);
  });
});

describe("baseSecurityHeaders", () => {
  const { hstsMaxAgeSec } = appConfig.security;
  const keys = (isProd: boolean) => new Map(baseSecurityHeaders({ isProd, hstsMaxAgeSec }).map((h) => [h.key, h.value]));

  it("sets the fixed headers everywhere", () => {
    const h = keys(false);
    expect(h.get("X-Content-Type-Options")).toBe("nosniff");
    expect(h.get("Referrer-Policy")).toBe("same-origin");
    expect(h.get("X-Frame-Options")).toBe("DENY");
    expect(h.get("Permissions-Policy")).toContain("camera=()");
    expect(h.has("Strict-Transport-Security")).toBe(false);
  });

  it("HSTS only in production, with the configured age", () => {
    expect(keys(true).get("Strict-Transport-Security")).toBe(`max-age=${hstsMaxAgeSec}; includeSubDomains`);
  });
});

describe("makeNonce", () => {
  it("is new every time and safe inside a CSP value", () => {
    const a = makeNonce();
    expect(a).not.toBe(makeNonce());
    expect(a).toMatch(/^[A-Za-z0-9+/]+=*$/);
    expect(atob(a)).toHaveLength(16);
  });
});
