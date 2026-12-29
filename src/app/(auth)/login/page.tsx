import { AuthCard, AuthLink, AuthNotice } from "@/components/auth/auth-parts";
import { LegalLinks } from "@/components/legal/legal-links";
import { ACCOUNT_NOTICES } from "@/lib/auth/account-forms";
import { ROUTES } from "@/lib/auth/routes";
import { JOIN_PARAM, isInviteToken, withJoinParam } from "@/lib/partners/invite";
import { NeverAskNote } from "@/components/security/never-ask-note";
import { PasskeyLoginButton } from "@/components/auth/passkey-login-button";
import { LoginForm } from "./login-form";

const NOTICES: Record<string, string> = {
  idle: "You were logged out after a period of inactivity.",
  everywhere: "You were logged out on all devices.",
  code: "The login wasn't finished. Please log in again.",
  ...ACCOUNT_NOTICES,
};

export default async function LoginPage({ searchParams }: PageProps<"/login">) {
  const params = await searchParams;
  const reason = params.reason;
  const joinParam = params[JOIN_PARAM];
  const joinToken = isInviteToken(joinParam) ? joinParam : undefined;
  const notice = typeof reason === "string" ? NOTICES[reason] : undefined;
  return (
    <>
      {notice && <AuthNotice>{notice}</AuthNotice>}
      {joinToken && <AuthNotice>Log in to add your partner. No account yet? Sign up below.</AuthNotice>}
      <AuthCard>
        <PasskeyLoginButton joinToken={joinToken} />
        <LoginForm joinToken={joinToken} />
        <AuthLink href={ROUTES.forgotPassword}>Forgot password?</AuthLink>
      </AuthCard>
      <AuthLink before="No account yet?" href={withJoinParam(ROUTES.signup, joinToken ?? null)}>Sign up</AuthLink>
      <NeverAskNote className="text-center" />
      <LegalLinks />
    </>
  );
}
