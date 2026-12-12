import { describe, expect, it } from "vitest";
import { appConfig } from "@/config/app.config";
import {
  deriveLockKey,
  formatRecoveryKey,
  isRightKey,
  lastChars,
  lockDetails,
  makeKeyCheck,
  newRecoveryKey,
  parseRecoveryKey,
  unlockDetails,
} from "./sync-crypto";

const f = appConfig.patients.sync;
const keyFrom = async (text: string) => deriveLockKey(parseRecoveryKey(text, f)!);
const details = { name: "Lexie Hunt", phone: "050-1234567", updatedAt: 1_700_000_000_000 };
const P1 = "11111111-1111-4111-8111-111111111111";
const P2 = "22222222-2222-4222-8222-222222222222";

describe("recovery key text", () => {
  it("is grouped with dashes and uses only the configured characters", () => {
    const key = newRecoveryKey(f);
    const groups = key.split("-");
    expect(groups.slice(0, -1).every((g) => g.length === f.recoveryKeyGroup)).toBe(true);
    expect([...key.replace(/-/g, "")].every((c) => f.recoveryKeyAlphabet.includes(c))).toBe(true);
  });

  it("turns back into the same bytes, forgiving spaces, dashes and lower case", () => {
    const bytes = crypto.getRandomValues(new Uint8Array(f.recoveryKeyBytes));
    const key = formatRecoveryKey(bytes, f);
    expect(parseRecoveryKey(key, f)).toEqual(bytes);
    expect(parseRecoveryKey(` ${key.toLowerCase().replace(/-/g, " ")} `, f)).toEqual(bytes);
  });

  it("refuses text that isn't a key", () => {
    const key = newRecoveryKey(f);
    expect(parseRecoveryKey(key.slice(0, -1), f)).toBeNull();
    expect(parseRecoveryKey(`${key}A`, f)).toBeNull();
    expect(parseRecoveryKey(key.replace(/^./, "0"), f)).toBeNull(); // 0 isn't in the alphabet
  });

  it("gives the last characters without dashes", () => {
    expect(lastChars("ABCD-EFGH-JK", f.confirmChars)).toBe("GHJK".slice(-f.confirmChars));
  });
});

describe("locking", () => {
  it("locks to gibberish and unlocks with the same key", async () => {
    const text = newRecoveryKey(f);
    const locked = await lockDetails(await keyFrom(text), P1, details);
    expect(locked).toMatch(/^v1\.[A-Za-z0-9+/=]+\.[A-Za-z0-9+/=]+$/);
    expect(locked).not.toContain("Lexie");
    expect(locked.length).toBeLessThanOrEqual(appConfig.patients.lockedMaxChars);
    // A device with the same key (derived again from the text) can unlock it.
    expect(await unlockDetails(await keyFrom(text), P1, locked)).toEqual(details);
  });

  it("locks the same details differently every time", async () => {
    const key = await keyFrom(newRecoveryKey(f));
    expect(await lockDetails(key, P1, details)).not.toBe(await lockDetails(key, P1, details));
  });

  it("can't be unlocked with another key, for another patient, or after a change", async () => {
    const key = await keyFrom(newRecoveryKey(f));
    const locked = await lockDetails(key, P1, details);
    expect(await unlockDetails(await keyFrom(newRecoveryKey(f)), P1, locked)).toBeNull();
    expect(await unlockDetails(key, P2, locked)).toBeNull();
    const changed = locked.slice(0, -4) + (locked.endsWith("AAA=") ? "BBB=" : "AAA=");
    expect(await unlockDetails(key, P1, changed)).toBeNull();
    expect(await unlockDetails(key, P1, "not locked text")).toBeNull();
  });

  it("keeps Hebrew names and long values", async () => {
    const key = await keyFrom(newRecoveryKey(f));
    const hebrew = { name: "דנה לוי".repeat(28), phone: "0".repeat(40), updatedAt: 1 };
    const locked = await lockDetails(key, P1, hebrew);
    expect(locked.length).toBeLessThanOrEqual(appConfig.patients.lockedMaxChars);
    expect(await unlockDetails(key, P1, locked)).toEqual(hebrew);
  });
});

describe("key check", () => {
  it("tells the right key from a wrong one", async () => {
    const text = newRecoveryKey(f);
    const check = await makeKeyCheck(await keyFrom(text));
    expect(await isRightKey(await keyFrom(text), check)).toBe(true);
    expect(await isRightKey(await keyFrom(newRecoveryKey(f)), check)).toBe(false);
  });
});
