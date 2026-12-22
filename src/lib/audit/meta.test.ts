import { readFileSync, readdirSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { appConfig } from "@/config/app.config";
import { AUDIT_EVENTS, auditMetadata, deviceHash, emailHash, isDeviceId } from "./meta";

const migrationsDir = new URL("../../../supabase/migrations/", import.meta.url);

describe("audit metadata", () => {
  const base = { ip: null, deviceId: null, userAgent: null, userAgentMaxLength: appConfig.audit.userAgentMaxLength };

  it("hashes the email like the database (lower-cased, trimmed) and never keeps it", () => {
    expect(emailHash("  Meredith.Grey@Test.Local ")).toBe(emailHash("meredith.grey@test.local"));
    expect(emailHash("a@b.c")).toMatch(/^[0-9a-f]{64}$/);
    const meta = auditMetadata({ ...base, email: "Meredith.Grey@test.local" });
    expect(JSON.stringify(meta)).not.toContain("@");
    expect(meta.email_hash).toBe(emailHash("meredith.grey@test.local"));
  });

  it("keeps only a hash of the browser id", () => {
    const id = "6f1c2a8e-4b0d-4c6e-9a77-0e5b1d2c3f40";
    const meta = auditMetadata({ ...base, deviceId: id });
    expect(meta.device).toBe(deviceHash(id));
    expect(JSON.stringify(meta)).not.toContain(id);
  });

  it("cuts the browser description to the configured length", () => {
    const meta = auditMetadata({ ...base, userAgent: "x".repeat(appConfig.audit.userAgentMaxLength + 50) });
    expect(String(meta.ua)).toHaveLength(appConfig.audit.userAgentMaxLength);
  });

  it("does not let extra fields replace the server's own", () => {
    const meta = auditMetadata({ ...base, ip: "10.0.0.1", extra: { ip: "1.2.3.4", step: "totp" } });
    expect(meta).toEqual({ ip: "10.0.0.1", step: "totp" });
  });

  it("accepts only browser ids it made", () => {
    expect(isDeviceId("6f1c2a8e-4b0d-4c6e-9a77-0e5b1d2c3f40")).toBe(true);
    expect(isDeviceId("<script>")).toBe(false);
    expect(isDeviceId(undefined)).toBe(false);
  });

  it("lists exactly the events the database accepts", () => {
    const file = readdirSync(migrationsDir).find((f) => f.endsWith("_audit_events.sql"));
    const sql = readFileSync(new URL(file!, migrationsDir), "utf8");
    const list = /p_action not in \(([^)]*)\)/.exec(sql)![1];
    const dbEvents = [...list.matchAll(/'([a-z_]+)'/g)].map((m) => m[1]);
    expect([...dbEvents].sort()).toEqual([...AUDIT_EVENTS].sort());
  });
});
