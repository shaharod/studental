import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { appConfig } from "@/config/app.config";

const server = vi.hoisted(() => ({
  pushPublicKey: vi.fn(),
  subscribePush: vi.fn(),
  unsubscribePush: vi.fn(),
  isPushSubscribed: vi.fn(),
}));
vi.mock("@/server/push/actions", () => server);

import { checkOwner, keyToBytes, notificationState, readState, turnOff, turnOn, turnOffOnLogout, type StateInput } from "./client";

const KEY = appConfig.push.deviceOwnerKey;
const ENDPOINT = "https://push.example.test/abc";
const SUB_JSON = { endpoint: ENDPOINT, keys: { p256dh: "p", auth: "a" } };
const OK = { ok: true, data: null };

/** A fake browser: one service worker registration with a PushManager. */
function fakeBrowser(opts: { permission?: NotificationPermission; answer?: NotificationPermission; hasSub?: boolean } = {}) {
  const sub = { endpoint: ENDPOINT, toJSON: () => SUB_JSON, unsubscribe: vi.fn(async () => true) };
  let current = opts.hasSub ? sub : null;
  const pushManager = {
    getSubscription: vi.fn(async () => current),
    subscribe: vi.fn(async () => (current = sub)),
  };
  sub.unsubscribe.mockImplementation(async () => {
    current = null;
    return true;
  });
  const reg = { pushManager };
  const notification = { permission: opts.permission ?? "default", requestPermission: vi.fn(async () => opts.answer ?? "granted") };
  const store = new Map<string, string>();
  vi.stubGlobal("Notification", notification);
  vi.stubGlobal("PushManager", function PushManager() {});
  vi.stubGlobal("window", globalThis);
  vi.stubGlobal("navigator", { serviceWorker: { getRegistration: async () => reg, ready: Promise.resolve(reg) } });
  vi.stubGlobal("localStorage", {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => void store.set(k, v),
    removeItem: (k: string) => void store.delete(k),
  });
  return { sub, pushManager, notification, store };
}

beforeEach(() => {
  vi.stubEnv("NODE_ENV", "production");
  server.pushPublicKey.mockResolvedValue({ ok: true, data: "BAAA" });
  server.subscribePush.mockResolvedValue(OK);
  server.unsubscribePush.mockResolvedValue(OK);
  server.isPushSubscribed.mockResolvedValue({ ok: true, data: true });
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  vi.clearAllMocks();
});

describe("notificationState", () => {
  const base: StateInput = { ios: false, standalone: false, supported: true, hasKey: true, permission: "granted", subscribed: true };
  it("iPhone browser first, even where push isn't supported", () => {
    expect(notificationState({ ...base, ios: true, supported: false })).toBe("ios-browser");
    expect(notificationState({ ...base, ios: true, standalone: true })).toBe("on");
  });
  it("then unsupported, unavailable, blocked, on/off", () => {
    expect(notificationState({ ...base, supported: false })).toBe("unsupported");
    expect(notificationState({ ...base, hasKey: false })).toBe("unavailable");
    expect(notificationState({ ...base, permission: "denied" })).toBe("blocked");
    expect(notificationState({ ...base, subscribed: false })).toBe("off");
    expect(notificationState({ ...base, permission: "default" })).toBe("off");
    expect(notificationState(base)).toBe("on");
  });
});

it("keyToBytes decodes base64url", () => {
  expect(Array.from(keyToBytes("_-8"))).toEqual([0xff, 0xef]);
});

describe("readState", () => {
  it("a dev build can't show notifications", async () => {
    fakeBrowser();
    vi.stubEnv("NODE_ENV", "development");
    expect(await readState(false, false)).toBe("unsupported");
  });
  it("no server key → unavailable", async () => {
    fakeBrowser({ permission: "granted", hasSub: true });
    server.pushPublicKey.mockResolvedValue({ ok: true, data: null });
    expect(await readState(false, false)).toBe("unavailable");
  });
  it("on only when the server knows this browser's subscription", async () => {
    fakeBrowser({ permission: "granted", hasSub: true });
    expect(await readState(false, false)).toBe("on");
    server.isPushSubscribed.mockResolvedValue({ ok: true, data: false });
    expect(await readState(false, false)).toBe("off");
  });
});

describe("turnOn", () => {
  it("asks, subscribes, saves on the server and remembers who", async () => {
    const b = fakeBrowser();
    expect(await turnOn("u1", KEY)).toEqual({ state: "on" });
    expect(b.pushManager.subscribe).toHaveBeenCalledWith(expect.objectContaining({ userVisibleOnly: true }));
    expect(server.subscribePush).toHaveBeenCalledWith(SUB_JSON);
    expect(b.store.get(KEY)).toBe("u1");
  });
  it("a no → blocked, nothing subscribed", async () => {
    const b = fakeBrowser({ answer: "denied" });
    expect(await turnOn("u1", KEY)).toEqual({ state: "blocked" });
    expect(b.pushManager.subscribe).not.toHaveBeenCalled();
  });
  it("the server refuses → the browser part is undone, error shown", async () => {
    const b = fakeBrowser();
    server.subscribePush.mockResolvedValue({ ok: false, error: "nope" });
    expect(await turnOn("u1", KEY)).toEqual({ state: "off", error: "nope" });
    expect(b.sub.unsubscribe).toHaveBeenCalled();
    expect(b.store.has(KEY)).toBe(false);
  });
});

describe("turnOff / logout", () => {
  it("tells the server, then unsubscribes the browser", async () => {
    const b = fakeBrowser({ permission: "granted", hasSub: true });
    expect((await turnOff()).ok).toBe(true);
    expect(server.unsubscribePush).toHaveBeenCalledWith(ENDPOINT);
    expect(b.sub.unsubscribe).toHaveBeenCalled();
  });
  it("logout never throws, and still removes the browser part when the server fails", async () => {
    const b = fakeBrowser({ permission: "granted", hasSub: true });
    server.unsubscribePush.mockRejectedValue(new Error("offline"));
    await expect(turnOffOnLogout()).resolves.toBeUndefined();
    expect(b.sub.unsubscribe).toHaveBeenCalled();
  });
});

describe("checkOwner", () => {
  it("another person's subscription is turned off", async () => {
    const b = fakeBrowser({ permission: "granted", hasSub: true });
    b.store.set(KEY, "u1");
    await checkOwner("u2", KEY);
    expect(server.subscribePush).toHaveBeenCalledWith(SUB_JSON); // moves the row to me, so I may delete it
    expect(server.unsubscribePush).toHaveBeenCalledWith(ENDPOINT);
    expect(b.sub.unsubscribe).toHaveBeenCalled();
    expect(b.store.has(KEY)).toBe(false);
  });
  it("mine is told to the server again", async () => {
    const b = fakeBrowser({ permission: "granted", hasSub: true });
    b.store.set(KEY, "u1");
    await checkOwner("u1", KEY);
    expect(server.subscribePush).toHaveBeenCalledWith(SUB_JSON);
    expect(b.sub.unsubscribe).not.toHaveBeenCalled();
  });
});
