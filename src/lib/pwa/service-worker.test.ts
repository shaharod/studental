import { describe, expect, it } from "vitest";
import { appConfig } from "@/config/app.config";
import { APP_ROUTES, CALENDAR_FOCUS, INBOX_PARAM, INBOX_QUERY, inboxRoute } from "@/lib/app-routes";
import { ROUTES, WELCOME_PARAM } from "@/lib/auth/routes";
import { buildServiceWorker, CACHEABLE_PREFIXES, SW_MESSAGES } from "./service-worker";
import { PUSH_RENEW_PATH, PUSH_SW_MESSAGES } from "@/lib/push/types";
import { iconPath, PWA_PATHS } from "./paths";

const options = {
  cacheName: `${appConfig.pwa.cachePrefix}-test`,
  cachePrefix: appConfig.pwa.cachePrefix,
  precache: [PWA_PATHS.offline],
  offlinePath: PWA_PATHS.offline,
  notSavedPath: PWA_PATHS.notSaved,
  pageCacheName: `${appConfig.offline.pageCachePrefix}-test`,
  pageCachePrefix: appConfig.offline.pageCachePrefix,
  pagePaths: [APP_ROUTES.home, APP_ROUTES.calendar, APP_ROUTES.patients, APP_ROUTES.courses, APP_ROUTES.inbox],
  pagePrefixes: [`${APP_ROUTES.patients}/`, `${APP_ROUTES.courses}/`],
  skipSaveParams: [WELCOME_PARAM, INBOX_PARAM, ...Object.values(CALENDAR_FOCUS), ...Object.values(INBOX_QUERY)],
  loginPath: ROUTES.login,
  timeoutMs: appConfig.offline.serverTimeoutMs,
  localDbName: appConfig.offline.localDbName,
  notificationIcon: iconPath("192"),
  inboxPath: inboxRoute(),
  renewPath: PUSH_RENEW_PATH,
};

/** Runs the script with stand-ins for the browser, and hands back its helpers. */
function load(script: string) {
  const listeners: Record<string, unknown> = {};
  const self = { addEventListener: (t: string, f: unknown) => (listeners[t] = f), location: { origin: "https://app.test" } };
  const helpers = new Function("self", `${script}\nreturn { isPage, staticFilesIn, pageKey, safeUrl, readPayload };`)(self) as {
    isPage: (p: string) => boolean;
    staticFilesIn: (html: string) => string[];
    pageKey: (u: URL) => string;
    safeUrl: (u: unknown) => string;
    readPayload: (data: { json: () => unknown } | null) => { title: string; body: string; url: string; badge: number | null; tag: string | null } | null;
  };
  return { helpers, listeners };
}

describe("offline helper (service worker)", () => {
  const script = buildServiceWorker(options);
  const { helpers, listeners } = load(script);

  it("is valid JavaScript and listens for install, activate, fetch and messages", () => {
    expect(Object.keys(listeners).sort()).toEqual([
      "activate", "fetch", "install", "message", "notificationclick", "push", "pushsubscriptionchange",
    ]);
  });

  it("app files: only /_next/static/", () => {
    expect(CACHEABLE_PREFIXES).toEqual(["/_next/static/"]);
    expect(script).toContain(JSON.stringify(CACHEABLE_PREFIXES));
  });

  it("saves only the logged-in app pages", () => {
    for (const p of ["/", "/calendar", "/patients", "/patients/P-AB12", "/courses", "/courses/x"]) expect(helpers.isPage(p)).toBe(true);
    for (const p of ["/login", "/account", "/account/devices", "/b/token", "/patients/", "/pwa/offline", "/calendarx"]) expect(helpers.isPage(p)).toBe(false);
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

  it("push: uses the configured icon, Inbox, renew route and message", () => {
    for (const v of [options.notificationIcon, options.inboxPath, options.renewPath, PUSH_SW_MESSAGES.arrived]) expect(script).toContain(JSON.stringify(v));
  });

  it("a page opened from a notification (?inbox=1) is not saved", () => {
    expect(options.skipSaveParams).toContain(INBOX_PARAM);
    expect(script).toContain(JSON.stringify(options.skipSaveParams));
  });

  it("the Inbox page is kept, but not a copy with a view or an open message in its address", () => {
    expect(helpers.isPage(APP_ROUTES.inbox)).toBe(true);
    for (const p of Object.values(INBOX_QUERY)) expect(options.skipSaveParams).toContain(p);
  });

  it("push: reads a well-formed message, ignores anything else", () => {
    const msg = (v: unknown) => ({ json: () => v });
    expect(helpers.readPayload(msg({ title: "New Booking Request", body: "Thu 17 Dec, 10:00", url: "/?inbox=1", badge: 2, tag: "b" }))).toEqual({
      title: "New Booking Request", body: "Thu 17 Dec, 10:00", url: "/?inbox=1", badge: 2, tag: "b",
    });
    // A bad count is left alone (not set), a missing address goes to the Inbox.
    expect(helpers.readPayload(msg({ title: "T", body: "B", badge: -1 }))).toEqual({ title: "T", body: "B", url: inboxRoute(), badge: null, tag: null });
    for (const bad of [null, "text", 5, {}, { title: "", body: "B" }, { title: "T" }, { title: 1, body: "B" }]) expect(helpers.readPayload(msg(bad))).toBeNull();
    expect(helpers.readPayload({ json: () => { throw new Error("not JSON"); } })).toBeNull();
    expect(helpers.readPayload(null)).toBeNull();
  });

  it("push: a tap only opens addresses of the app itself", () => {
    expect(helpers.safeUrl("/?inbox=1")).toBe("/?inbox=1");
    expect(helpers.safeUrl("https://app.test/calendar?x=1#y")).toBe("/calendar?x=1#y");
    for (const bad of ["https://evil.test/?inbox=1", "//evil.test/x", "javascript:alert(1)", undefined, 5]) expect(helpers.safeUrl(bad)).toBe(inboxRoute());
  });
});
