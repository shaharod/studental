/**
 * Which install instructions fit this phone. Pure functions, so they're easy to test.
 */

export type InstallPlatform = "ios" | "android" | "other";

/**
 * iPhone/iPad: install only through Share → Add to Home Screen.
 * Android: the browser can show its own "Install app" window.
 * (iPads say "Macintosh" but have a touch screen.)
 */
export function installPlatform(userAgent: string, maxTouchPoints: number): InstallPlatform {
  if (/iPhone|iPad|iPod/.test(userAgent)) return "ios";
  if (/Macintosh/.test(userAgent) && maxTouchPoints > 1) return "ios";
  if (/Android/.test(userAgent)) return "android";
  return "other";
}

/** True on a phone or tablet (where the install banner makes sense). */
export function isMobile(userAgent: string, maxTouchPoints: number): boolean {
  return installPlatform(userAgent, maxTouchPoints) !== "other" || /Mobi/.test(userAgent);
}

/** Should the install banner show, given when "Not now" was last tapped (ms) or null? */
export function bannerSnoozed(snoozedAtMs: number | null, nowMs: number, snoozeDays: number): boolean {
  if (snoozedAtMs === null || Number.isNaN(snoozedAtMs)) return false;
  return nowMs - snoozedAtMs < snoozeDays * 24 * 60 * 60_000;
}
