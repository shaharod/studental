/**
 * "New login to your account" (L2): the email sent when someone logs in from a device not seen
 * before. Pure functions (easy to test). PRIVACY: only the time, a rough device description
 * ("Safari on iPhone") and links; never an IP address, a patient or a code.
 */
import { NEVER_ASKS } from "./wording";

export type NewLoginEmail = { subject: string; text: string; html: string };

/** "Safari on iPhone", "Chrome on Mac", or "an unknown browser" (from the browser's User-Agent). */
export function describeDevice(userAgent: string | null | undefined): string {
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
  if (browser && os) return `${browser} on ${os}`;
  if (browser) return browser;
  if (os) return `a browser on ${os}`;
  return "an unknown browser";
}

function escapeHtml(s: string): string {
  return s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c] as string);
}

export function newLoginEmail(o: {
  firstName: string;
  when: Date;
  device: string;
  timeZone: string;
  formatLocale: string;
  /** Full address of the Forgot Password page. */
  forgotUrl: string;
  /** Full address of Account Settings (Log out of all devices). */
  accountUrl: string;
}): NewLoginEmail {
  const when = new Intl.DateTimeFormat(o.formatLocale, {
    timeZone: o.timeZone,
    dateStyle: "full",
    timeStyle: "short",
  }).format(o.when);
  const hi = o.firstName ? `Hi ${o.firstName},` : "Hi,";
  const lines = [
    hi,
    "",
    `Someone just logged in to your Studental account from a device we haven't seen before: ${o.device}, on ${when}.`,
    "",
    "If this was you, you don't need to do anything.",
    "",
    "If it wasn't you, change your password now and log out of all devices:",
    `Change your password: ${o.forgotUrl}`,
    `Log out of all devices (Account Settings): ${o.accountUrl}`,
    "",
    NEVER_ASKS,
  ];
  const html = `<p>${escapeHtml(hi)}</p>
<p>Someone just logged in to your Studental account from a device we haven't seen before: <strong>${escapeHtml(o.device)}</strong>, on ${escapeHtml(when)}.</p>
<p>If this was you, you don't need to do anything.</p>
<p>If it wasn't you, change your password now and log out of all devices:</p>
<p><a href="${escapeHtml(o.forgotUrl)}">Change your password</a><br><a href="${escapeHtml(o.accountUrl)}">Log out of all devices (Account Settings)</a></p>
<p style="color:#71717a;font-size:13px">${escapeHtml(NEVER_ASKS)}</p>`;
  return { subject: "New login to your Studental account", text: lines.join("\n"), html };
}
