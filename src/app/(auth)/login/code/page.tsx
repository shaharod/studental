/**
 * "Check Your Email": the 6-digit code after a right password, on a browser that hasn't passed
 * a code lately (Revision 4 step 2). Only a half login gets here (the proxy sees to it).
 */
import { appConfig } from "@/config/app.config";
import { AuthCard } from "@/components/auth/auth-parts";
import { NeverAskNote } from "@/components/security/never-ask-note";
import { NEVER_ASK_CODE } from "@/lib/email/login-code";
import { JOIN_PARAM, isInviteToken } from "@/lib/partners/invite";
import { loginCodeStatus } from "@/server/auth/code-actions";
import { CodeForm } from "./code-form";
import { getT } from "@/lib/i18n/server";

export default async function LoginCodePage({ searchParams }: PageProps<"/login/code">) {
  const params = await searchParams;
  const join = params[JOIN_PARAM];
  const [status, t] = await Promise.all([loginCodeStatus(), getT()]);
  const C = t.auth.code;
  const { length, validMin, resendSec } = appConfig.auth.loginCode;
  return (
    <>
      <AuthCard
        title={C.title}
        text={
          <>
            {C.sentBefore(length)}
            <span dir="ltr">{status.maskedEmail}</span>
            {C.sentAfter(validMin)}
          </>
        }
      >
        <CodeForm
          joinToken={isInviteToken(join) ? join : undefined}
          codeLength={length}
          codeWaiting={status.codeWaiting}
          resendInSec={status.resendInSec}
          resendSec={resendSec}
        />
      </AuthCard>
      <p className="text-center text-footnote text-ink-2">{NEVER_ASK_CODE}</p>
      <NeverAskNote className="text-center" />
    </>
  );
}
