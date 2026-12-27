/**
 * "New device added" (Revision 4): the email sent when one of my devices approves a new one, so a
 * device added behind my back doesn't go unnoticed. Pure function (easy to test). PRIVACY: only
 * the time, the device's name (as the new device described itself, e.g. "Safari on iPhone") and
 * links; never an IP address, a patient or a code.
 */
import { NEVER_ASKS } from "./wording";

function escapeHtml(s: string): string {
  return s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c] as string);
}

export type NewDeviceEmail = { subject: string; text: string; html: string };

export function newDeviceEmail(o: {
  firstName: string;
  when: Date;
  /** The new device's name, as saved. */
  device: string;
  timeZone: string;
  formatLocale: string;
  /** Full address of My Devices (remove a device there). */
  devicesUrl: string;
  /** Full address of the Forgot Password page. */
  forgotUrl: string;
}): NewDeviceEmail {
  const when = new Intl.DateTimeFormat(o.formatLocale, {
    timeZone: o.timeZone,
    dateStyle: "full",
    timeStyle: "short",
  }).format(o.when);
  const hi = o.firstName ? `Hi ${o.firstName},` : "Hi,";
  const lines = [
    hi,
    "",
    `A new device was added to your Studental account: ${o.device}, on ${when}. It can now see your patients' names.`,
    "",
    "If this was you, you don't need to do anything.",
    "",
    "If it wasn't you, remove the device and change your password now:",
    `Remove the device (My Devices): ${o.devicesUrl}`,
    `Change your password: ${o.forgotUrl}`,
    "",
    NEVER_ASKS,
  ];
  const html = `<p>${escapeHtml(hi)}</p>
<p>A new device was added to your Studental account: <strong>${escapeHtml(o.device)}</strong>, on ${escapeHtml(when)}. It can now see your patients' names.</p>
<p>If this was you, you don't need to do anything.</p>
<p>If it wasn't you, remove the device and change your password now:</p>
<p><a href="${escapeHtml(o.devicesUrl)}">Remove the device (My Devices)</a><br><a href="${escapeHtml(o.forgotUrl)}">Change your password</a></p>
<p style="color:#71717a;font-size:13px">${escapeHtml(NEVER_ASKS)}</p>`;
  return { subject: "New device added to your Studental account", text: lines.join("\n"), html };
}
