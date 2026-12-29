import type { Metadata } from "next";
import { AuthCard, AuthLink } from "@/components/auth/auth-parts";
import { ROUTES } from "@/lib/auth/routes";
import { NeverAskNote } from "@/components/security/never-ask-note";
import { getT } from "@/lib/i18n/server";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getT()).auth.checkEmail.title };
}


// After sign-up (email confirmation on) or Forgot Password.
export default async function CheckEmailPage({ searchParams }: PageProps<"/check-email">) {
  const reason = (await searchParams).for;
  const t = await getT();
  const C = t.auth.checkEmail;
  const text = reason === "reset" ? C.reset : C.signup;
  return (
    <>
      <AuthCard title={C.title} text={<p role="status">{text}</p>}>
        <p className="text-subhead text-ink-2">{C.spam}</p>
        <NeverAskNote />
      </AuthCard>
      <AuthLink href={ROUTES.login}>{C.backToLogin}</AuthLink>
    </>
  );
}
