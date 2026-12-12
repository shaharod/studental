import "fake-indexeddb/auto"; // an in-memory IndexedDB, as in a browser
import { describe, expect, it } from "vitest";
import { appConfig } from "@/config/app.config";
import { openPatientStore } from "./local-store";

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

describe("recovery key on this device", () => {
  it("is empty at first, then kept, then removed", async () => {
    const store = await openPatientStore(appConfig.patients.localDbName, "44444444-4444-4444-8444-444444444444");
    expect(await store.getRecoveryKey()).toBeNull();
    await store.setRecoveryKey("ABCD-EFGH");
    expect(await store.getRecoveryKey()).toBe("ABCD-EFGH");
    await store.setRecoveryKey(null);
    expect(await store.getRecoveryKey()).toBeNull();
    store.close();
  });
});
