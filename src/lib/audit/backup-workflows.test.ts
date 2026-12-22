// The backup workflow templates repeat values from the config (GitHub reads only literals).
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { appConfig } from "@/config/app.config";

const read = (name: string) => readFileSync(new URL(`../../../scripts/backup/workflows/${name}`, import.meta.url), "utf8");
const cron = (yml: string) => /- cron: "([^"]+)"/.exec(yml)?.[1];

describe("backup workflow templates", () => {
  it("backup.yml runs at backup.cronUtc and keeps backups backup.keepDays", () => {
    const yml = read("backup.yml");
    expect(cron(yml)).toBe(appConfig.backup.cronUtc);
    expect(/retention-days: (\d+)/.exec(yml)?.[1]).toBe(String(appConfig.backup.keepDays));
  });

  it("keep-awake.yml runs at backup.keepAwakeCronUtc", () => {
    expect(cron(read("keep-awake.yml"))).toBe(appConfig.backup.keepAwakeCronUtc);
  });

  it("both skip instead of failing when the secrets are missing", () => {
    for (const name of ["backup.yml", "keep-awake.yml"]) expect(read(name)).toContain("::notice::");
  });

  it("the backup is locked before it is kept", () => {
    const yml = read("backup.yml");
    expect(yml).toContain("--cipher-algo AES256");
    expect(yml.indexOf("gpg --batch")).toBeLessThan(yml.indexOf("upload-artifact"));
  });
});
