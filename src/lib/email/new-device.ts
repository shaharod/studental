/**
 * "New device added" (Revision 4): the email sent when one of my devices approves a new one, so a
 * device added behind my back doesn't go unnoticed. Pure function (easy to test). PRIVACY: only
 * the time, the device's name (as the new device described itself, e.g. "Safari on iPhone") and
 * links; never an IP address, a patient or a code.
 * `w`: the words in the recipient's language (`t.email`); English when left out.
 */
import { boldIn, englishEmail, escapeHtml, fullWhen, wrapDir, type EmailTexts } from "./html";

export type NewDeviceEmail = { subject: string; text: string; html: string };

export function newDeviceEmail(
  o: {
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
  },
  w: EmailTexts = englishEmail(),
): NewDeviceEmail {
  const when = fullWhen(o.when, o.formatLocale, o.timeZone);
  const hi = w.hi(o.firstName);
  const lines = [
    hi,
    "",
    w.newDeviceSaid(o.device, when),
    "",
    w.ifYou,
    "",
    w.newDeviceNotYou,
    `${w.removeDevice}: ${o.devicesUrl}`,
    `${w.changePassword}: ${o.forgotUrl}`,
    "",
    w.neverAsk,
  ];
  const html = `<p>${escapeHtml(hi)}</p>
<p>${boldIn((d) => w.newDeviceSaid(d, when), [o.device])}</p>
<p>${escapeHtml(w.ifYou)}</p>
<p>${escapeHtml(w.newDeviceNotYou)}</p>
<p><a href="${escapeHtml(o.devicesUrl)}">${escapeHtml(w.removeDevice)}</a><br><a href="${escapeHtml(o.forgotUrl)}">${escapeHtml(w.changePassword)}</a></p>
<p style="color:#71717a;font-size:13px">${escapeHtml(w.neverAsk)}</p>`;
  return { subject: w.newDeviceSubject, text: lines.join("\n"), html: wrapDir(html, w) };
}
