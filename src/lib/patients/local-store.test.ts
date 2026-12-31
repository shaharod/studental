import "fake-indexeddb/auto"; // an in-memory IndexedDB, as in a browser
import { describe, expect, it, vi } from "vitest";
import { appConfig } from "@/config/app.config";
import { countUnsent, openPatientStore, PATIENTS_WIPED_EVENT, wipeAllPatientStores, wipeDue, wipePatientStore } from "./local-store";

const A = "11111111-1111-4111-8111-111111111111";
const B = "22222222-2222-4222-8222-222222222222";
const patient = {
  patientId: "33333333-3333-4333-8333-333333333333",
  code: `${appConfig.patients.codePrefix}TEST`,
  name: "Lexie",
  phone: "050",
  updatedAt: 1,
};

describe("on-device patient store", () => {
  it("saves, reads and removes", async () => {
    const store = await openPatientStore(appConfig.patients.localDbName, A);
    await store.put(patient);
    expect(await store.all()).toEqual([patient]);
    await store.put({ ...patient, name: "Lexie K" });
    expect((await store.all())[0].name).toBe("Lexie K");
    await store.remove(patient.patientId);
    expect(await store.all()).toEqual([]);
    store.close();
  });

  it("keeps each account's list separate", async () => {
    const a = await openPatientStore(appConfig.patients.localDbName, A);
    const b = await openPatientStore(appConfig.patients.localDbName, B);
    await a.putMany([patient]);
    expect(await b.all()).toEqual([]);
    a.close();
    b.close();
  });
});

describe("Clearing this device", () => {
  it("clears only this account's names on this device", async () => {
    const C = "55555555-5555-4555-8555-555555555555";
    const D = "66666666-6666-4666-8666-666666666666";
    const c = await openPatientStore(appConfig.patients.localDbName, C);
    const d = await openPatientStore(appConfig.patients.localDbName, D);
    await c.put(patient);
    await d.put(patient);
    await c.clear();
    expect(await c.all()).toEqual([]);
    expect(await d.all()).toEqual([patient]);
    c.close();
    d.close();
  });

  it("marks unsent changes (O2) and clears only the versions that reached the server", async () => {
    const C = "44444444-4444-4444-8444-444444444444";
    const db = appConfig.patients.localDbName;
    const store = await openPatientStore(db, C);
    const other = { ...patient, patientId: "55555555-5555-4555-8555-555555555555" };
    await store.putMany([{ ...patient, updatedAt: 5 }, { ...other, updatedAt: 7 }]);
    await store.markUnsent({ patientId: patient.patientId, updatedAt: 5 });
    await store.markUnsent({ patientId: other.patientId, updatedAt: 7 });
    expect(await countUnsent(db, C)).toBe(2);
    expect(await countUnsent(db, A)).toBe(0); // another account's marks aren't counted
    // A sync that uploaded an older version (3) doesn't clear the newer change (5).
    await store.clearUnsent([{ patientId: patient.patientId, updatedAt: 3 }]);
    expect(await store.getUnsent()).toEqual({ [patient.patientId]: 5, [other.patientId]: 7 });
    await store.clearUnsent([{ patientId: patient.patientId, updatedAt: 5 }]);
    expect(await store.getUnsent()).toEqual({ [other.patientId]: 7 });
    await store.clearAllUnsent();
    expect(await countUnsent(db, C)).toBe(0);
    // Marks never show up among the patients (nothing to lock, upload or export).
    expect(await store.all()).toEqual([{ ...patient, updatedAt: 5 }, { ...other, updatedAt: 7 }]);
    store.close();
  });
});

describe("wiping this device's names (it was removed from my devices)", () => {
  it("finishes even while the list is open elsewhere, which closes and is told", async () => {
    const items = new Map<string, string>();
    vi.stubGlobal("localStorage", {
      getItem: (k: string) => items.get(k) ?? null,
      setItem: (k: string, v: string) => items.set(k, v),
      removeItem: (k: string) => items.delete(k),
    });
    vi.stubGlobal("window", new EventTarget());
    const told: string[] = [];
    window.addEventListener(PATIENTS_WIPED_EVENT, () => told.push("wiped"));
    const E = "77777777-7777-4777-8777-777777777777";
    const db = appConfig.patients.localDbName;
    let closed = false;
    const open = await openPatientStore(db, E, () => (closed = true)); // e.g. the list on another page or tab
    await open.put(patient);
    expect(wipeDue(db, E)).toBe(false);

    expect(await wipePatientStore(db, E, appConfig.patients.wipeWaitMs)).toBe(true);
    expect(closed).toBe(true);
    expect(wipeDue(db, E)).toBe(false); // done: no wipe left for the next start
    expect(told).toEqual(["wiped", "wiped"]); // before (lists let go) and after (lists reopen empty)
    const again = await openPatientStore(db, E);
    expect(await again.all()).toEqual([]);
    again.close();
    vi.unstubAllGlobals();
  });

  it("names off: every account's names go, other databases stay", async () => {
    const db = appConfig.patients.localDbName;
    for (const user of [A, B]) {
      const store = await openPatientStore(db, user);
      await store.put(patient);
      store.close();
    }
    await new Promise((resolve) => (indexedDB.open("studental-something-else").onsuccess = (e) => ((e.target as IDBOpenDBRequest).result.close(), resolve(null))));
    await wipeAllPatientStores(db);
    await vi.waitFor(async () => {
      const left = (await indexedDB.databases()).map((d) => d.name);
      expect(left.filter((n) => n?.startsWith(`${db}-`))).toEqual([]);
      expect(left).toContain("studental-something-else");
    });
  });

  it("a mark never outlives its patient, and a clock set back doesn't keep one forever", async () => {
    const C = "88888888-8888-4888-8888-888888888888";
    const db = appConfig.patients.localDbName;
    const store = await openPatientStore(db, C);
    const other = { ...patient, patientId: "99999999-9999-4999-8999-999999999999" };
    // Deleted before its change was sent: the mark goes with the patient.
    await store.putMany([{ ...patient, updatedAt: 5 }, other]);
    await store.markUnsent({ patientId: patient.patientId, updatedAt: 5 });
    await store.remove(patient.patientId);
    expect(await countUnsent(db, C)).toBe(0);
    // A mark left behind by an older version of the app (no such patient here) doesn't count either.
    await store.markUnsent({ patientId: patient.patientId, updatedAt: 5 });
    expect(await countUnsent(db, C)).toBe(0);
    // Marked at 100, then the clock was set back and the patient saved again at 50: 50 was sent, nothing waits.
    await store.markUnsent({ patientId: other.patientId, updatedAt: 100 });
    await store.put({ ...other, updatedAt: 50 });
    await store.clearUnsent([{ patientId: other.patientId, updatedAt: 40 }]); // an older version: still waiting
    expect(await countUnsent(db, C)).toBe(1);
    await store.clearUnsent([{ patientId: other.patientId, updatedAt: 50 }]);
    expect(await countUnsent(db, C)).toBe(0);
    store.close();
  });
});
