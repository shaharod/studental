/**
 * Writes supabase/app_settings.sql from src/config/app.config.ts.
 *
 * That SQL is applied:
 *   - locally: automatically on `supabase db reset` (a seed path in config.jsonc)
 *   - in production: as a deploy step (documented in the README later)
 *
 * Run: npm run config:sync-db
 */
import { writeFileSync } from "node:fs";
import { loadConfig } from "../src/config/app.config.ts";
import { dbSettings, renderSql } from "../src/config/db-settings.ts";

const outFile = new URL("../supabase/app_settings.sql", import.meta.url);
writeFileSync(outFile, renderSql(dbSettings(loadConfig())));
console.log(`Wrote ${outFile.pathname}`);
