import { afterEach, describe, expect, it, vi } from "vitest";
import { setAppBadgeCount } from "./badge";

const original = Object.getOwnPropertyDescriptor(globalThis, "navigator");
function withNavigator(nav: object) {
  Object.defineProperty(globalThis, "navigator", { value: nav, configurable: true });
}
afterEach(() => {
  if (original) Object.defineProperty(globalThis, "navigator", original);
});

describe("app icon count", () => {
  it("sets the count, and clears it at 0", async () => {
    const setAppBadge = vi.fn().mockResolvedValue(undefined);
    const clearAppBadge = vi.fn().mockResolvedValue(undefined);
    withNavigator({ setAppBadge, clearAppBadge });
    await setAppBadgeCount(3);
    expect(setAppBadge).toHaveBeenCalledWith(3);
    await setAppBadgeCount(0);
    expect(clearAppBadge).toHaveBeenCalledTimes(1);
    await setAppBadgeCount(-2);
    await setAppBadgeCount(Number.NaN);
    expect(clearAppBadge).toHaveBeenCalledTimes(3);
    expect(setAppBadge).toHaveBeenCalledTimes(1);
  });

  it("does nothing where the device has no app badge", async () => {
    withNavigator({});
    await expect(setAppBadgeCount(2)).resolves.toBeUndefined();
    await expect(setAppBadgeCount(0)).resolves.toBeUndefined();
  });

  it("never throws (refused by the browser)", async () => {
    withNavigator({ setAppBadge: () => Promise.reject(new Error("no")), clearAppBadge: () => { throw new Error("no"); } });
    await expect(setAppBadgeCount(2)).resolves.toBeUndefined();
    await expect(setAppBadgeCount(0)).resolves.toBeUndefined();
  });
});
