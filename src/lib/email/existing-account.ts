/**
 * "You already have a Studental account" (2026-12-31): sent when someone signs up with an email that
 * already has an account. The sign-up page says "check your email" either way (it doesn't tell who has an
 * account); only the inbox's owner learns it. Pure function. PRIVACY: only links.
 * `w`: the words in the recipient's language (`t.email`); English when left out.
 */
import { englishEmail, escapeHtml, wrapDir, type EmailTexts } from "./html";

export type ExistingAccountEmail = { subject: string; text: string; html: string };

export function existingAccountEmail(
  o: {
    /** Full address of the Log In page. */
    loginUrl: string;
    /** Full address of the Forgot Password page. */
    forgotUrl: string;
  },
  w: EmailTexts = englishEmail(),
): ExistingAccountEmail {
  const hi = w.hi("");
  const lines = [
    hi,
    "",
    w.existingSaid,
    "",
    w.existingLogIn,
    `${w.logIn}: ${o.loginUrl}`,
    `${w.chooseNewPassword}: ${o.forgotUrl}`,
    "",
    w.existingNotYou,
    "",
    w.neverAsk,
  ];
  const html = `<p>${escapeHtml(hi)}</p>
<p>${escapeHtml(w.existingSaid)}</p>
<p>${escapeHtml(w.existingLogIn)}</p>
<p><a href="${escapeHtml(o.loginUrl)}">${escapeHtml(w.logIn)}</a><br><a href="${escapeHtml(o.forgotUrl)}">${escapeHtml(w.chooseNewPassword)}</a></p>
<p>${escapeHtml(w.existingNotYou)}</p>
<p style="color:#71717a;font-size:13px">${escapeHtml(w.neverAsk)}</p>`;
  return { subject: w.existingSubject, text: lines.join("\n"), html: wrapDir(html, w) };
}
