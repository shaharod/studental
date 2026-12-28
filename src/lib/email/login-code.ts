/**
 * The login code email (Revision 4 step 2): sent after a right password from a browser that
 * hasn't passed a code in the last auth.loginCode.trustDays days. Pure function (easy to test).
 * PRIVACY: the code, how long it works and the device; never an IP address or a patient.
 */
import { NEVER_ASKS } from "./wording";

export type LoginCodeEmail = { subject: string; text: string; html: string };

/** The anti-scam line for the code (in the email and on the code page). */
export const NEVER_ASK_CODE = "Studental will never ask you for this code. Don't share it with anyone.";

function escapeHtml(s: string): string {
  return s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c] as string);
}

export function loginCodeEmail(o: {
  firstName: string;
  code: string;
  validMin: number;
  /** "Safari on iPhone" (describeDevice). */
  device: string;
  /** Full address of the Forgot Password page. */
  forgotUrl: string;
}): LoginCodeEmail {
  const hi = o.firstName ? `Hi ${o.firstName},` : "Hi,";
  const lines = [
    hi,
    "",
    `Your Studental login code is: ${o.code}`,
    "",
    `It works for ${o.validMin} minutes, for a login from ${o.device}.`,
    "",
    NEVER_ASK_CODE,
    "",
    "If you didn't just try to log in, someone knows your password: change it now.",
    `Change your password: ${o.forgotUrl}`,
    "",
    NEVER_ASKS,
  ];
  const html = `<p>${escapeHtml(hi)}</p>
<p>Your Studental login code is:</p>
<p style="font-size:28px;font-weight:bold;letter-spacing:4px">${escapeHtml(o.code)}</p>
<p>It works for ${o.validMin} minutes, for a login from <strong>${escapeHtml(o.device)}</strong>.</p>
<p><strong>${escapeHtml(NEVER_ASK_CODE)}</strong></p>
<p>If you didn't just try to log in, someone knows your password: <a href="${escapeHtml(o.forgotUrl)}">change it now</a>.</p>
<p style="color:#71717a;font-size:13px">${escapeHtml(NEVER_ASKS)}</p>`;
  return { subject: `${o.code} is your Studental login code`, text: lines.join("\n"), html };
}
