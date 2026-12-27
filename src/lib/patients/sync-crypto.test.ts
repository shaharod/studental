import { describe, expect, it } from "vitest";
import { appConfig } from "@/config/app.config";
import { newDataKey } from "@/lib/devices/device-crypto";
import { lockDetails, unlockDetails } from "./sync-crypto";

const details = { name: "Lexie Hunt", phone: "050-1234567", updatedAt: 1_700_000_000_000 };
const P1 = "11111111-1111-4111-8111-111111111111";
const P2 = "22222222-2222-4222-8222-222222222222";

describe("locking", () => {
  it("locks to gibberish and unlocks with the same key", async () => {
    const key = await newDataKey();
    const locked = await lockDetails(key, P1, details);
    expect(locked).toMatch(/^v1\.[A-Za-z0-9+/=]+\.[A-Za-z0-9+/=]+$/);
    expect(locked).not.toContain("Lexie");
    expect(locked.length).toBeLessThanOrEqual(appConfig.patients.lockedMaxChars);
    // Any of my devices (same data key) can unlock it.
    expect(await unlockDetails(key, P1, locked)).toEqual(details);
  });

  it("locks the same details differently every time", async () => {
    const key = await newDataKey();
    expect(await lockDetails(key, P1, details)).not.toBe(await lockDetails(key, P1, details));
  });

  it("can't be unlocked with another key, for another patient, or after a change", async () => {
    const key = await newDataKey();
    const locked = await lockDetails(key, P1, details);
    expect(await unlockDetails(await newDataKey(), P1, locked)).toBeNull();
    expect(await unlockDetails(key, P2, locked)).toBeNull();
    const changed = locked.slice(0, -4) + (locked.endsWith("AAA=") ? "BBB=" : "AAA=");
    expect(await unlockDetails(key, P1, changed)).toBeNull();
    expect(await unlockDetails(key, P1, "not locked text")).toBeNull();
  });

  it("keeps Hebrew names and long values", async () => {
    const key = await newDataKey();
    const hebrew = { name: "דנה לוי".repeat(28), phone: "0".repeat(40), updatedAt: 1 };
    const locked = await lockDetails(key, P1, hebrew);
    expect(locked.length).toBeLessThanOrEqual(appConfig.patients.lockedMaxChars);
    expect(await unlockDetails(key, P1, locked)).toEqual(hebrew);
  });
});
