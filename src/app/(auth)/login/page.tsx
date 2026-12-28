import Link from "next/link";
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
      {notice && <p className="rounded-lg bg-zinc-100 px-3 py-2 text-sm dark:bg-zinc-900">{notice}</p>}
      {joinToken && (
        <p className="rounded-lg bg-zinc-100 px-3 py-2 text-sm dark:bg-zinc-900">
          Log in to add your partner. No account yet? Sign up below.
        </p>
      )}
      <PasskeyLoginButton joinToken={joinToken} />
      <LoginForm joinToken={joinToken} />
      <p className="-mt-2 text-center text-sm">
        <Link href={ROUTES.forgotPassword} className="underline">Forgot password?</Link>
      </p>
      <p className="text-center text-sm">
        No account yet?{" "}
        <Link href={withJoinParam(ROUTES.signup, joinToken ?? null)} className="underline">
          Sign up
        </Link>
      </p>
      <NeverAskNote className="text-center" />
      <LegalLinks />
    </>
  );
}
