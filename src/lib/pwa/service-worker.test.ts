import { describe, expect, it } from "vitest";
import { appConfig } from "@/config/app.config";
import { buildServiceWorker, CACHEABLE_PREFIXES } from "./service-worker";
import { PWA_PATHS } from "./paths";

const options = {
  cacheName: `${appConfig.pwa.cachePrefix}-test`,
  cachePrefix: appConfig.pwa.cachePrefix,
  precache: [PWA_PATHS.offline],
  offlinePath: PWA_PATHS.offline,
};

describe("offline helper (service worker)", () => {
  const script = buildServiceWorker(options);

  it("is valid JavaScript", () => {
    expect(() => new Function(script)).not.toThrow();
  });

  it("stores only app code files, never pages or data", () => {
    expect(CACHEABLE_PREFIXES).toEqual(["/_next/static/"]);
    expect(script).toContain(JSON.stringify(CACHEABLE_PREFIXES));
    // The only places that write to storage: install (precache) and the app-files branch.
    expect(script.match(/cache\.put\(|addAll\(/g)).toHaveLength(2);
  });

  it("uses the configured names", () => {
    expect(script).toContain(JSON.stringify(options.cacheName));
    expect(script).toContain(JSON.stringify(PWA_PATHS.offline));
  });
});
