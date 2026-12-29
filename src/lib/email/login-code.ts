/**
 * The login code email (Revision 4 step 2): sent after a right password from a browser that
 * hasn't passed a code in the last auth.loginCode.trustDays days. Pure function (easy to test).
 * PRIVACY: the code, how long it works and the device; never an IP address or a patient.
 * `w`: the words in the recipient's language (`t.email`); English when left out.
 */
import { boldIn, englishEmail, escapeHtml, wrapDir, type EmailTexts } from "./html";

export type LoginCodeEmail = { subject: string; text: string; html: string };

/** The anti-scam line for the code (English; the screens use t.email.neverAskCode). */
export const NEVER_ASK_CODE = englishEmail().neverAskCode;

export function loginCodeEmail(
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
): LoginCodeEmail {
  const hi = w.hi(o.firstName);
  const lines = [
    hi,
    "",
    `${w.loginCodeIs} ${o.code}`,
    "",
    w.loginCodeWorks(o.validMin, o.device),
    "",
    w.neverAskCode,
    "",
    w.loginNotYou,
    `${w.changePassword}: ${o.forgotUrl}`,
    "",
    w.neverAsk,
  ];
  const html = `<p>${escapeHtml(hi)}</p>
<p>${escapeHtml(w.loginCodeIs)}</p>
<p style="font-size:28px;font-weight:bold;letter-spacing:4px" dir="ltr">${escapeHtml(o.code)}</p>
<p>${boldIn((d) => w.loginCodeWorks(o.validMin, d), [o.device])}</p>
<p><strong>${escapeHtml(w.neverAskCode)}</strong></p>
<p>${escapeHtml(w.loginNotYou)} <a href="${escapeHtml(o.forgotUrl)}">${escapeHtml(w.changeItNow)}</a>.</p>
<p style="color:#71717a;font-size:13px">${escapeHtml(w.neverAsk)}</p>`;
  return { subject: w.loginCodeSubject(o.code), text: lines.join("\n"), html: wrapDir(html, w) };
}
