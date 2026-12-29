/**
 * After a login is complete (server only; NOT a server action, so the browser can't call it).
 */
import "server-only";
import { formatLocaleOf, getLocale, getT } from "@/lib/i18n/server";
import { headers } from "next/headers";
import { after } from "next/server";
import { appConfig } from "@/config/app.config";
import { ROUTES } from "@/lib/auth/routes";
import { describeDevice, newLoginEmail } from "@/lib/email/new-login";
import { auditLogin } from "@/server/admin/audit";
import { siteOrigin } from "@/server/auth/origin";
import { sendEmail } from "@/server/email/send";

/**
 * A login is complete: write it to the audit log (L4) and, from a device not seen before, send
 * "New login to your account" (L2). The email goes out after the page has answered.
 */
export async function loginFinished(
  userId: string,
  email: string,
  meta: Record<string, unknown> | undefined,
  step: "password" | "code" | "passkey",
): Promise<void> {
  const { newDevice } = await auditLogin(userId, { step });
  // After an emailed code, the code email already told them about this login.
  if (step === "code" || !newDevice || !appConfig.email.newLoginOn || !email) return;
  const userAgent = (await headers()).get("user-agent");
  const origin = await siteOrigin();
  // The language of this browser (the login page's language; the cookie follows the profile).
  const [t, locale] = await Promise.all([getT(), getLocale()]);
  const message = newLoginEmail(
    {
      firstName: typeof meta?.first_name === "string" ? meta.first_name : "",
      when: new Date(),
      device: describeDevice(userAgent, t.email),
      timeZone: appConfig.calendar.timeZone,
      formatLocale: formatLocaleOf(locale),
      forgotUrl: `${origin}${ROUTES.forgotPassword}`,
      accountUrl: `${origin}/account`,
    },
    t.email,
  );
  after(() => sendEmail({ to: email, ...message }));
}

