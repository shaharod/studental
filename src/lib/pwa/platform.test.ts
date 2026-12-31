import { describe, expect, it } from "vitest";
import { installPlatform, isMobile, isPhoneBrowser } from "./platform";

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

describe("isPhoneBrowser", () => {
  const off = { standalone: false, installedMark: "" };
  it("is a phone or tablet that isn't the installed app", () => {
    for (const userAgent of [UA.iphone, UA.ipad, UA.android]) {
      expect(isPhoneBrowser({ ...off, userAgent, maxTouchPoints: 5 })).toBe(true);
      expect(isPhoneBrowser({ ...off, userAgent, maxTouchPoints: 5, standalone: true })).toBe(false);
    }
    expect(isPhoneBrowser({ ...off, userAgent: UA.mac, maxTouchPoints: 0 })).toBe(false);
  });
  it("counts a marked test browser as installed, only when a mark is set", () => {
    const marked = { userAgent: `${UA.android} Mark`, maxTouchPoints: 5, standalone: false };
    expect(isPhoneBrowser({ ...marked, installedMark: "Mark" })).toBe(false);
    expect(isPhoneBrowser({ ...marked, installedMark: "" })).toBe(true);
    expect(isPhoneBrowser({ ...marked, userAgent: UA.android, installedMark: "Mark" })).toBe(true);
  });
});
