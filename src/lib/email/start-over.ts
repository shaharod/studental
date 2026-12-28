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
