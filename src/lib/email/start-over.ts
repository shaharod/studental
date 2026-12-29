/**
 * "Your patient names were reset" (Revision 4 step 3): sent after Start Over, so a Start Over behind my back
 * doesn't go unnoticed. Pure function. PRIVACY: only the time, the device's name and links.
 * `w`: the words in the recipient's language (`t.email`); English when left out.
 */
import { englishEmail, escapeHtml, fullWhen, wrapDir, type EmailTexts } from "./html";

export type StartOverEmail = { subject: string; text: string; html: string };

export function startOverEmail(
  o: {
    firstName: string;
    when: Date;
    /** The device that started over, as saved. */
    device: string;
    timeZone: string;
    formatLocale: string;
    /** Full address of the Forgot Password page. */
    forgotUrl: string;
  },
  w: EmailTexts = englishEmail(),
): StartOverEmail {
  const when = fullWhen(o.when, o.formatLocale, o.timeZone);
  const hi = w.hi(o.firstName);
  const said = w.startOverSaid(o.device, when);
  const lines = [hi, "", said, "", w.ifYou, "", w.notYouChange, o.forgotUrl, "", w.neverAsk];
  const html = `<p>${escapeHtml(hi)}</p>
<p>${escapeHtml(said)}</p>
<p>${escapeHtml(w.ifYou)}</p>
<p>${escapeHtml(w.notYouChange)} <a href="${escapeHtml(o.forgotUrl)}">${escapeHtml(w.changePassword)}</a></p>
<p style="color:#71717a;font-size:13px">${escapeHtml(w.neverAsk)}</p>`;
  return { subject: w.startOverSubject, text: lines.join("\n"), html: wrapDir(html, w) };
}

/**
 * The Start Over code (no passkey on the account): sent when someone presses Start Over, BEFORE anything changes.
 * Doubles as an early warning: if it wasn't me, I change my password (which logs every other session out).
 */
export function startOverCodeEmail(
  o: {
    firstName: string;
    code: string;
    validMin: number;
    /** "Safari on iPhone" (describeDevice). */
    device: string;
    /** Full address of the Forgot Password page. */
    forgotUrl: string;
  },
  w: EmailTexts = englishEmail(),
): StartOverEmail {
  const hi = w.hi(o.firstName);
  const asked = w.startOverAsked(o.device);
  const lines = [hi, "", asked, "", w.yourCode(o.code), w.codeWorks(o.validMin), "", w.startOverWarn, o.forgotUrl, "", w.neverAsk];
  const code = `<strong style="font-size:20px;letter-spacing:2px" dir="ltr">${escapeHtml(o.code)}</strong>`;
  const html = `<p>${escapeHtml(hi)}</p>
<p>${escapeHtml(asked)}</p>
<p>${escapeHtml(w.yourCode("\u0000")).replace("\u0000", code)}<br>${escapeHtml(w.codeWorks(o.validMin))}</p>
<p>${escapeHtml(w.startOverWarn)} <a href="${escapeHtml(o.forgotUrl)}">${escapeHtml(w.changePassword)}</a></p>
<p style="color:#71717a;font-size:13px">${escapeHtml(w.neverAsk)}</p>`;
  return { subject: w.startOverCodeSubject, text: lines.join("\n"), html: wrapDir(html, w) };
}
