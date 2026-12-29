import type { Metadata } from "next";
import { AuthCard, AuthLink } from "@/components/auth/auth-parts";
import { ROUTES } from "@/lib/auth/routes";
import { NeverAskNote } from "@/components/security/never-ask-note";

export const metadata: Metadata = { title: "Check Your Email" };

const TEXT = {
  signup: "We sent you an email. Open the link in it to confirm your address, then you can use Studental.",
  reset: "If an account exists for that email, we sent it a link to choose a new password. The link works once and only for a short time.",
} as const;

// After sign-up (email confirmation on) or Forgot Password.
export default async function CheckEmailPage({ searchParams }: PageProps<"/check-email">) {
  const reason = (await searchParams).for;
  const text = reason === "reset" ? TEXT.reset : TEXT.signup;
  return (
    <>
      <AuthCard title="Check Your Email" text={<p role="status">{text}</p>}>
        <p className="text-subhead text-ink-2">Nothing there? Check the spam folder. The email comes from Studental.</p>
        <NeverAskNote />
      </AuthCard>
      <AuthLink href={ROUTES.login}>Back to Log In</AuthLink>
    </>
  );
}
