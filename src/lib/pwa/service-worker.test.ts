import { describe, expect, it } from "vitest";
import { appConfig } from "@/config/app.config";
import { APP_ROUTES, CALENDAR_FOCUS } from "@/lib/app-routes";
import { ROUTES, WELCOME_PARAM } from "@/lib/auth/routes";
import { buildServiceWorker, CACHEABLE_PREFIXES, SW_MESSAGES } from "./service-worker";
import { PWA_PATHS } from "./paths";

const options = {
  cacheName: `${appConfig.pwa.cachePrefix}-test`,
  cachePrefix: appConfig.pwa.cachePrefix,
  precache: [PWA_PATHS.offline],
  offlinePath: PWA_PATHS.offline,
  notSavedPath: PWA_PATHS.notSaved,
  pageCacheName: `${appConfig.offline.pageCachePrefix}-test`,
  pageCachePrefix: appConfig.offline.pageCachePrefix,
  pagePaths: [APP_ROUTES.home, APP_ROUTES.calendar, APP_ROUTES.patients, APP_ROUTES.courses],
  pagePrefixes: [`${APP_ROUTES.patients}/`, `${APP_ROUTES.courses}/`],
  skipSaveParams: [WELCOME_PARAM, ...Object.values(CALENDAR_FOCUS)],
  loginPath: ROUTES.login,
  timeoutMs: appConfig.offline.serverTimeoutMs,
  localDbName: appConfig.offline.localDbName,
};

/** Runs the script with stand-ins for the browser, and hands back its helpers. */
function load(script: string) {
  const listeners: Record<string, unknown> = {};
  const self = { addEventListener: (t: string, f: unknown) => (listeners[t] = f), location: { origin: "https://app.test" } };
  const helpers = new Function("self", `${script}\nreturn { isPage, staticFilesIn, pageKey };`)(self) as {
    isPage: (p: string) => boolean;
    staticFilesIn: (html: string) => string[];
    pageKey: (u: URL) => string;
  };
  return { helpers, listeners };
}

describe("offline helper (service worker)", () => {
  const script = buildServiceWorker(options);
  const { helpers, listeners } = load(script);

  it("is valid JavaScript and listens for install, activate, fetch and messages", () => {
    expect(Object.keys(listeners).sort()).toEqual(["activate", "fetch", "install", "message"]);
  });

  it("app files: only /_next/static/", () => {
    expect(CACHEABLE_PREFIXES).toEqual(["/_next/static/"]);
    expect(script).toContain(JSON.stringify(CACHEABLE_PREFIXES));
  });

  it("saves only the logged-in app pages", () => {
    for (const p of ["/", "/calendar", "/patients", "/patients/P-AB12", "/courses", "/courses/x"]) expect(helpers.isPage(p)).toBe(true);
    for (const p of ["/login", "/account", "/account/sync", "/b/token", "/patients/", "/pwa/offline", "/calendarx"]) expect(helpers.isPage(p)).toBe(false);
  });

  it("keeps a page by its path (query ignored)", () => {
    const u = new URL("https://app.test/calendar?appointment=1&at=x");
    expect(helpers.pageKey(u)).toBe("https://app.test/calendar");
  });

  it("finds the app files a page needs", () => {
    const html = `<script src="/_next/static/chunks/a.js" async></script><link href="/_next/static/css/b.css">"/_next/static/chunks/a.js"`;
    expect(helpers.staticFilesIn(html)).toEqual(["/_next/static/chunks/a.js", "/_next/static/css/b.css"]);
  });

  it("uses the configured names and messages", () => {
    for (const v of [options.cacheName, options.pageCacheName, options.pageCachePrefix, options.loginPath, options.localDbName, PWA_PATHS.offline, PWA_PATHS.notSaved, SW_MESSAGES.warm, SW_MESSAGES.wiped])
      expect(script).toContain(JSON.stringify(v));
    expect(script).toContain(`const TIMEOUT_MS = ${options.timeoutMs};`);
  });

  it("the page copies use their own storage name, apart from the app files", () => {
    expect(options.pageCachePrefix.startsWith(options.cachePrefix)).toBe(false);
    expect(options.cachePrefix.startsWith(options.pageCachePrefix)).toBe(false);
  });
});
