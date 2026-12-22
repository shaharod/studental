import type { Metadata } from "next";
import Link from "next/link";
import { ROUTES } from "@/lib/auth/routes";
import { NEVER_ASKS } from "@/lib/email/wording";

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
      <h2 className="text-xl font-semibold">Check Your Email</h2>
      <p role="status" className="text-sm text-zinc-700 dark:text-zinc-300">{text}</p>
      <p className="text-sm text-zinc-600 dark:text-zinc-400">
        Nothing there? Check the spam folder. The email comes from Studental.
      </p>
      <p className="text-xs text-zinc-500 dark:text-zinc-400">{NEVER_ASKS}</p>
      <p className="text-center text-sm">
        <Link href={ROUTES.login} className="underline">Back to Log In</Link>
      </p>
    </>
  );
}
