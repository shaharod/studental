import Link from "next/link";
import { LegalLinks } from "@/components/legal/legal-links";
import { appConfig } from "@/config/app.config";
import { ROUTES } from "@/lib/auth/routes";
import { JOIN_PARAM, isInviteToken, withJoinParam } from "@/lib/partners/invite";
import { SignUpForm } from "./signup-form";

// A server component: it reads the config on the server and passes only the
// number the form needs to the browser.
export default async function SignUpPage({ searchParams }: PageProps<"/signup">) {
  const joinParam = (await searchParams)[JOIN_PARAM];
  const joinToken = isInviteToken(joinParam) ? joinParam : undefined;
  return (
    <>
      <SignUpForm
        passwordMinLength={appConfig.auth.passwordMinLength}
        nameMaxLength={appConfig.profile.nameMaxLength}
        joinToken={joinToken}
        legalHrefs={{ privacy: ROUTES.privacy, terms: ROUTES.terms }}
      />
      <p className="text-center text-sm">
        Already have an account?{" "}
        <Link href={withJoinParam(ROUTES.login, joinToken ?? null)} className="underline">
          Log in
        </Link>
      </p>
      <LegalLinks />
    </>
  );
}
