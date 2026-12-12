import { describe, expect, it } from "vitest";
import { appConfig } from "@/config/app.config";
import { planSync } from "./sync-merge";

const p = (n: number, updatedAt: number, name = `Name ${n}`) => ({
  patientId: `${n}${n}${n}${n}${n}${n}${n}${n}-${n}${n}${n}${n}-4${n}${n}${n}-8${n}${n}${n}-${String(n).repeat(12)}`,
  code: `${appConfig.patients.codePrefix}${n}`,
  name,
  phone: "",
  updatedAt,
});

describe("planSync", () => {
  it("takes patients only the server has, and sends up those only this device has", () => {
    const r = planSync([p(1, 10)], [p(2, 20)]);
    expect(r.patients.map((x) => x.name).sort()).toEqual(["Name 1", "Name 2"]);
    expect(r.added).toBe(1);
    expect(r.toSend.map((x) => x.name)).toEqual(["Name 1"]);
  });

  it("the newer copy wins either way", () => {
    const r1 = planSync([p(1, 10, "old")], [p(1, 20, "new")]);
    expect(r1.patients[0].name).toBe("new");
    expect(r1.updated).toBe(1);
    expect(r1.toSend).toEqual([]);
    const r2 = planSync([p(1, 30, "mine")], [p(1, 20, "theirs")]);
    expect(r2.patients[0].name).toBe("mine");
    expect(r2.toSend.map((x) => x.name)).toEqual(["mine"]);
  });

  it("sends nothing when both are the same", () => {
    expect(planSync([p(1, 10)], [p(1, 10)]).toSend).toEqual([]);
  });
});
