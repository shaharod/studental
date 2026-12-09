import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { loadConfig } from "./app.config";
import { dbSettings, renderSql } from "./db-settings";

describe("database settings", () => {
  it("supabase/app_settings.sql is in sync with the config (run npm run config:sync-db)", () => {
    const committed = readFileSync(new URL("../../supabase/app_settings.sql", import.meta.url), "utf8");
    expect(committed).toBe(renderSql(dbSettings(loadConfig({}))));
  });

  it("escapes quotes in values", () => {
    expect(renderSql({ "a.b": "it's" })).toContain(`'"it''s"'::jsonb`);
  });
});
