import "fake-indexeddb/auto"; // an in-memory IndexedDB, as in a browser
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { appConfig } from "@/config/app.config";
import { NOT_SAVED_OFFLINE } from "@/lib/form-messages";
import { configureOfflineCopy, withOfflineCopy } from "./copy";
import { wipeOfflineData } from "./wipe";

const { serverTimeoutMs, localDbName, pageCachePrefix } = appConfig.offline;
const A = "11111111-1111-4111-8111-111111111111";
const B = "22222222-2222-4222-8222-222222222222";
const down = () => Promise.reject(new TypeError("Failed to fetch"));

describe("withOfflineCopy", () => {
  beforeEach(async () => {
    configureOfflineCopy({ serverTimeoutMs, localDbName, pageCachePrefix });
    await wipeOfflineData();
  });
  afterEach(() => vi.useRealTimers());

  it("fresh answer: passed on (savedAt null) and saved for later", async () => {
    const fresh = await withOfflineCopy(A, "k", async () => ({ ok: true, data: [1, 2] }));
    expect(fresh).toEqual({ ok: true, data: [1, 2], savedAt: null });
    const offline = await withOfflineCopy(A, "k", down);
    expect(offline.ok && offline.data).toEqual([1, 2]);
    expect(offline.ok && typeof offline.savedAt).toBe("number");
  });

  it("server error: passed through, nothing saved, the old copy kept", async () => {
    await withOfflineCopy(A, "k", async () => ({ ok: true, data: "old" }));
    expect(await withOfflineCopy(A, "k", async () => ({ ok: false, error: "nope" }))).toEqual({ ok: false, error: "nope", offline: false });
    const offline = await withOfflineCopy(A, "k", down);
    expect(offline.ok && offline.data).toBe("old");
  });

  it("offline with nothing saved: NOT_SAVED_OFFLINE", async () => {
    expect(await withOfflineCopy(A, "never", down)).toEqual({ ok: false, error: NOT_SAVED_OFFLINE, offline: true });
  });

  it("copies are per user", async () => {
    await withOfflineCopy(A, "k", async () => ({ ok: true, data: "a's" }));
    expect((await withOfflineCopy(B, "k", down)).ok).toBe(false);
  });

  it("a server slower than serverTimeoutMs counts as down", async () => {
    await withOfflineCopy(A, "k", async () => ({ ok: true, data: "saved" }));
    vi.useFakeTimers();
    const slow = withOfflineCopy(A, "k", () => new Promise(() => {}));
    await vi.advanceTimersByTimeAsync(serverTimeoutMs + 1);
    vi.useRealTimers();
    const r = await slow;
    expect(r.ok && r.data).toBe("saved");
  });

  it("logout wipe deletes the saved data", async () => {
    await withOfflineCopy(A, "k", async () => ({ ok: true, data: 1 }));
    await wipeOfflineData();
    expect((await withOfflineCopy(A, "k", down)).ok).toBe(false);
  });

  it("tells the connection state whether the server answered", async () => {
    const seen: boolean[] = [];
    const target = new EventTarget();
    vi.stubGlobal("window", target);
    target.addEventListener("studental-offline-server", (e) => seen.push((e as CustomEvent<{ ok: boolean }>).detail.ok));
    await withOfflineCopy(A, "k", async () => ({ ok: true, data: 1 }));
    await withOfflineCopy(A, "k", down);
    vi.unstubAllGlobals();
    expect(seen).toEqual([true, false]);
  });
});
