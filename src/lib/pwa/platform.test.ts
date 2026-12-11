import { describe, expect, it } from "vitest";
import { appConfig } from "@/config/app.config";
import { bannerSnoozed, installPlatform, isMobile } from "./platform";

const UA = {
  iphone: "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148 Safari/604.1",
  ipad: "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 Version/18.0 Safari/605.1.15",
  android: "Mozilla/5.0 (Linux; Android 14; Pixel 7) AppleWebKit/537.36 Chrome/131.0 Mobile Safari/537.36",
  mac: "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 Chrome/131.0 Safari/537.36",
};

describe("installPlatform", () => {
  it("finds iPhones, iPads (which say Macintosh) and Android", () => {
    expect(installPlatform(UA.iphone, 5)).toBe("ios");
    expect(installPlatform(UA.ipad, 5)).toBe("ios");
    expect(installPlatform(UA.android, 5)).toBe("android");
  });
  it("treats a Mac without a touch screen as other", () => {
    expect(installPlatform(UA.mac, 0)).toBe("other");
    expect(isMobile(UA.mac, 0)).toBe(false);
    expect(isMobile(UA.iphone, 5)).toBe(true);
  });
});

describe("bannerSnoozed", () => {
  const days = appConfig.pwa.installBannerSnoozeDays;
  const day = 24 * 60 * 60_000;
  const now = Date.now();
  it("shows the banner when never snoozed", () => {
    expect(bannerSnoozed(null, now, days)).toBe(false);
  });
  it("hides it during the snooze, shows it again after", () => {
    expect(bannerSnoozed(now - (days - 1) * day, now, days)).toBe(true);
    expect(bannerSnoozed(now - (days + 1) * day, now, days)).toBe(false);
  });
});
