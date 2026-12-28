/**
 * "Your patient names were reset" (Revision 4 step 3): sent after Start Over, so a Start Over behind my back
 * doesn't go unnoticed. Pure function. PRIVACY: only the time, the device's name and links.
 */
import { NEVER_ASKS } from "./wording";

function escapeHtml(s: string): string {
  return s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c] as string);
}

export type StartOverEmail = { subject: string; text: string; html: string };

export function startOverEmail(o: {
  firstName: string;
  when: Date;
  /** The device that started over, as saved. */
  device: string;
  timeZone: string;
  formatLocale: string;
  /** Full address of the Forgot Password page. */
  forgotUrl: string;
}): StartOverEmail {
  const when = new Intl.DateTimeFormat(o.formatLocale, { timeZone: o.timeZone, dateStyle: "full", timeStyle: "short" }).format(o.when);
  const hi = o.firstName ? `Hi ${o.firstName},` : "Hi,";
  const said = `Your Studental account started over on a new device: ${o.device}, on ${when}. Patient names and phone numbers saved before were deleted, and every other device was removed. Patient codes, appointments, procedures and courses are unchanged.`;
  const lines = [hi, "", said, "", "If this was you, you don't need to do anything.", "", "If it wasn't you, change your password now:", o.forgotUrl, "", NEVER_ASKS];
  const html = `<p>${escapeHtml(hi)}</p>
<p>${escapeHtml(said)}</p>
<p>If this was you, you don't need to do anything.</p>
<p>If it wasn't you, <a href="${escapeHtml(o.forgotUrl)}">change your password now</a>.</p>
<p style="color:#71717a;font-size:13px">${escapeHtml(NEVER_ASKS)}</p>`;
  return { subject: "Your Studental patient names were reset", text: lines.join("\n"), html };
}

/**
 * The Start Over code (no passkey on the account): sent when someone presses Start Over, BEFORE anything changes.
 * Doubles as an early warning: if it wasn't me, I change my password (which logs every other session out).
 */
export function startOverCodeEmail(o: {
  firstName: string;
  code: string;
  validMin: number;
  /** "Safari on iPhone" (describeDevice). */
  device: string;
  /** Full address of the Forgot Password page. */
  forgotUrl: string;
}): StartOverEmail {
  const hi = o.firstName ? `Hi ${o.firstName},` : "Hi,";
  const asked = `Someone asked to start over your Studental account on ${o.device}. Patient names and phone numbers saved before would be deleted, and your other devices removed.`;
  const warn = "If this wasn't you, don't share this code with anyone, and change your password now:";
  const lines = [hi, "", asked, "", `Your code: ${o.code}`, `It works for ${o.validMin} minutes.`, "", warn, o.forgotUrl, "", NEVER_ASKS];
  const html = `<p>${escapeHtml(hi)}</p>
<p>${escapeHtml(asked)}</p>
<p>Your code: <strong style="font-size:20px;letter-spacing:2px">${escapeHtml(o.code)}</strong><br>It works for ${o.validMin} minutes.</p>
<p>${escapeHtml(warn)} <a href="${escapeHtml(o.forgotUrl)}">change your password</a>.</p>
<p style="color:#71717a;font-size:13px">${escapeHtml(NEVER_ASKS)}</p>`;
  return { subject: "Your Studental Start Over code", text: lines.join("\n"), html };
}
