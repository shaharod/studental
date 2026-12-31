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

/** True on a phone or tablet (the install steps differ from a computer's). */
export function isMobile(userAgent: string, maxTouchPoints: number): boolean {
  return installPlatform(userAgent, maxTouchPoints) !== "other" || /Mobi/.test(userAgent);
}

/**
 * A phone or tablet BROWSER, not the installed app: it shows patient codes only and never becomes a device.
 * `installedMark` (config pwa.installedUaMark, off in the live app): a test browser with this text in its name counts as installed.
 */
export function isPhoneBrowser(o: { userAgent: string; maxTouchPoints: number; standalone: boolean; installedMark: string }): boolean {
  if (o.standalone || (o.installedMark !== "" && o.userAgent.includes(o.installedMark))) return false;
  return isMobile(o.userAgent, o.maxTouchPoints);
}
