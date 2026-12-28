/**
 * "Check Your Email": the 6-digit code after a right password, on a browser that hasn't passed
 * a code lately (Revision 4 step 2). Only a half login gets here (the proxy sees to it).
 */
import { appConfig } from "@/config/app.config";
import { NeverAskNote } from "@/components/security/never-ask-note";
import { NEVER_ASK_CODE } from "@/lib/email/login-code";
import { JOIN_PARAM, isInviteToken } from "@/lib/partners/invite";
import { loginCodeStatus } from "@/server/auth/code-actions";
import { CodeForm } from "./code-form";

export default async function LoginCodePage({ searchParams }: PageProps<"/login/code">) {
  const params = await searchParams;
  const join = params[JOIN_PARAM];
  const status = await loginCodeStatus();
  const { length, validMin, resendSec } = appConfig.auth.loginCode;
  return (
    <>
      <div className="flex flex-col gap-2 text-center">
        <h2 className="text-xl font-semibold">Check Your Email</h2>
        <p className="text-sm text-zinc-600 dark:text-zinc-400">
          We sent a {length}-digit code to <span dir="ltr">{status.maskedEmail}</span>. It works for {validMin} minutes.
          Check the spam folder too.
        </p>
      </div>
      <CodeForm
        joinToken={isInviteToken(join) ? join : undefined}
        codeLength={length}
        codeWaiting={status.codeWaiting}
        resendInSec={status.resendInSec}
        resendSec={resendSec}
      />
      <p className="text-center text-xs text-zinc-600 dark:text-zinc-400">{NEVER_ASK_CODE}</p>
      <NeverAskNote className="text-center" />
    </>
  );
}
