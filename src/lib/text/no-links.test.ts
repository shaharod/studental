import { describe, expect, it } from "vitest";
import { appConfig } from "@/config/app.config";
import { hasWebAddress, linkPatterns } from "./no-links";

describe("no web addresses (anti-scam, M5)", () => {
  const links = [
    "see example.com", "bit.ly/abc", "https://x", "http://pay", "WWW.Pay", "pay.co.il now", "wa.me/972500000000",
    "10.0.0.1", "Pay at evil.xyz.", "unknown.zzz/path",
  ];
  const plain = [
    "Composite filling", "Clinic 3, second floor", "Dr. Me", "e.g. Room 4", "Tooth 3.5mm", "Bldg.B", "Bring your X-rays",
    "Root canal (36). Next visit", "שחזור קומפוזיט",
  ];
  it.each(links)("finds a link in %s", (t) => expect(hasWebAddress(t)).toBe(true));
  it.each(plain)("lets %s through", (t) => expect(hasWebAddress(t)).toBe(false));
  it("the endings come from config (text.linkTlds)", () => {
    expect(hasWebAddress("see example.com", linkPatterns(["xyz"]))).toBe(false);
    expect(appConfig.text.linkTlds).toContain("com");
  });
});
