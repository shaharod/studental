import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { pageColorOf } from "@/lib/appearance/palettes";
import { appConfig } from "@/config/app.config";
import { APP_ROUTES } from "@/lib/app-routes";
import { buildManifest } from "./manifest";
import { iconList, PWA_PATHS } from "./paths";

describe("install file (manifest)", () => {
  const m = buildManifest(appConfig);

  it("opens the Home screen full screen, with the configured names and colors", () => {
    expect(m.display).toBe("standalone");
    expect(m.start_url).toBe(APP_ROUTES.home);
    expect(m.id).toBe("/"); // installed apps are recognised by it
    expect(m.name).toBe(appConfig.pwa.name);
    expect(m.short_name).toBe(appConfig.pwa.shortName);
    expect(m.theme_color).toBe(pageColorOf(appConfig.appearance.defaultPalette));
  });

  it("lists a normal and a maskable icon for every configured size", () => {
    for (const size of appConfig.pwa.iconSizes) {
      const at = m.icons!.filter((i) => i.sizes === `${size}x${size}`);
      expect(at.map((i) => i.purpose).sort()).toEqual(["any", "maskable"]);
    }
    for (const icon of m.icons!) expect(icon.src.startsWith(PWA_PATHS.iconBase + "/")).toBe(true);
  });

  it("has an iPhone icon too", () => {
    expect(iconList(appConfig.pwa.iconSizes, appConfig.pwa.appleIconSize).find((i) => i.name === "apple")?.size).toBe(
      appConfig.pwa.appleIconSize,
    );
  });
});

describe("login check (src/proxy.ts) skips the install files", () => {
  // The matcher must be written out in proxy.ts, so read it from the file.
  const source = readFileSync("src/proxy.ts", "utf8");
  const pattern = /matcher: \["(.+)"\]/.exec(source)![1].replaceAll("\\\\", "\\");
  const matches = (path: string) => new RegExp(`^${pattern}$`).test(path);

  it("still checks normal pages", () => {
    for (const path of Object.values(APP_ROUTES)) expect(matches(path)).toBe(true);
  });

  it("lets phones fetch the manifest, helper, offline page, ping and icons without a login", () => {
    const icons = iconList(appConfig.pwa.iconSizes, appConfig.pwa.appleIconSize).map((i) => `${PWA_PATHS.iconBase}/${i.name}`);
    for (const path of [PWA_PATHS.manifest, PWA_PATHS.serviceWorker, PWA_PATHS.offline, PWA_PATHS.ping, PWA_PATHS.notSaved, PWA_PATHS.notSavedScript, ...icons]) {
      expect(matches(path), path).toBe(false);
    }
  });
});
