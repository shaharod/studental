import { AuthCard, AuthLink, AuthNotice } from "@/components/auth/auth-parts";
import { ROUTES } from "@/lib/auth/routes";
import { JOIN_PARAM, isInviteToken, withJoinParam } from "@/lib/partners/invite";
import { NeverAskNote } from "@/components/security/never-ask-note";
import { PasskeyLoginButton } from "@/components/auth/passkey-login-button";
import { LoginForm } from "./login-form";
import { getT } from "@/lib/i18n/server";


export default async function LoginPage({ searchParams }: PageProps<"/login">) {
  const params = await searchParams;
  const reason = params.reason;
  const joinParam = params[JOIN_PARAM];
  const joinToken = isInviteToken(joinParam) ? joinParam : undefined;
  const t = await getT();
  const L = t.auth.login;
  const notices: Record<string, string> = L.notices;
  const notice = typeof reason === "string" && Object.hasOwn(notices, reason) ? notices[reason] : undefined;
  return (
    <>
      {notice && <AuthNotice>{notice}</AuthNotice>}
      {joinToken && <AuthNotice>{L.joinNotice}</AuthNotice>}
      <AuthCard>
        <PasskeyLoginButton joinToken={joinToken} />
        <LoginForm joinToken={joinToken} />
        <AuthLink href={ROUTES.forgotPassword} className="lg:hidden">{L.forgot}</AuthLink>
      </AuthCard>
      {/* Computers: both links on one line. */}
      <div className="flex flex-wrap items-center justify-center gap-x-4 lg:justify-between">
        <AuthLink href={ROUTES.forgotPassword} className="max-lg:hidden">{L.forgot}</AuthLink>
        <AuthLink before={L.noAccount} href={withJoinParam(ROUTES.signup, joinToken ?? null)}>{L.signUp}</AuthLink>
      </div>
      <NeverAskNote className="text-center" />
    </>
  );
}
