/**
 * "New login to your account" (L2): the email sent when someone logs in from a device not seen
 * before. Pure functions (easy to test). PRIVACY: only the time, a rough device description
 * ("Safari on iPhone") and links; never an IP address, a patient or a code.
 */
import { boldIn, englishEmail, escapeHtml, fullWhen, wrapDir, type EmailTexts } from "./html";

export type NewLoginEmail = { subject: string; text: string; html: string };

/** "Safari on iPhone", "Chrome on Mac", or "an unknown browser" (from the browser's User-Agent). */
/** "Safari on iPhone", "Chrome on Mac", or "an unknown browser" (from the browser's User-Agent). */
/** `w`: words in the reader's language (`t.email`); English when left out. */
export function describeDevice(userAgent: string | null | undefined, w: EmailTexts = englishEmail()): string {
  const ua = userAgent ?? "";
  const os = /iPhone/.test(ua)
    ? "iPhone"
    : /iPad/.test(ua)
      ? "iPad"
      : /Android/.test(ua)
        ? "Android"
        : /Mac OS X|Macintosh/.test(ua)
          ? "Mac"
          : /Windows/.test(ua)
            ? "Windows"
            : /Linux/.test(ua)
              ? "Linux"
              : null;
  // Order matters: Edge and Chrome on iPhone also say "Safari"; Chrome on iPhone says CriOS.
  const browser = /Edg\//.test(ua)
    ? "Edge"
    : /Firefox\/|FxiOS/.test(ua)
      ? "Firefox"
      : /Chrome\/|CriOS/.test(ua)
        ? "Chrome"
        : /Safari\//.test(ua)
          ? "Safari"
          : null;
  if (browser && os) return w.deviceOn(browser, os);
  if (browser) return browser;
  if (os) return w.deviceBrowserOn(os);
  return w.deviceUnknown;
}

export function newLoginEmail(
  o: {
    firstName: string;
    when: Date;
    device: string;
    timeZone: string;
    formatLocale: string;
    /** Full address of the Forgot Password page. */
    forgotUrl: string;
    /** Full address of Account Settings (Log out of all devices). */
    accountUrl: string;
  },
  w: EmailTexts = englishEmail(),
): NewLoginEmail {
  const when = fullWhen(o.when, o.formatLocale, o.timeZone);
  const hi = w.hi(o.firstName);
  const lines = [
    hi,
    "",
    w.newLoginSaid(o.device, when),
    "",
    w.ifYou,
    "",
    w.newLoginNotYou,
    `${w.changePassword}: ${o.forgotUrl}`,
    `${w.logOutAll}: ${o.accountUrl}`,
    "",
    w.neverAsk,
  ];
  const html = `<p>${escapeHtml(hi)}</p>
<p>${boldIn((d) => w.newLoginSaid(d, when), [o.device])}</p>
<p>${escapeHtml(w.ifYou)}</p>
<p>${escapeHtml(w.newLoginNotYou)}</p>
<p><a href="${escapeHtml(o.forgotUrl)}">${escapeHtml(w.changePassword)}</a><br><a href="${escapeHtml(o.accountUrl)}">${escapeHtml(w.logOutAll)}</a></p>
<p style="color:#71717a;font-size:13px">${escapeHtml(w.neverAsk)}</p>`;
  return { subject: w.newLoginSubject, text: lines.join("\n"), html: wrapDir(html, w) };
}
