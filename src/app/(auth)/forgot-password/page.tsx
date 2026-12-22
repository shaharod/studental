import type { Metadata } from "next";
import Link from "next/link";
import { ROUTES } from "@/lib/auth/routes";
import { ForgotPasswordForm } from "./forgot-password-form";

export const metadata: Metadata = { title: "Forgot Password" };

// L2: ask for a link to choose a new password. The same answer for every email (no hint which ones have an account).
export default function ForgotPasswordPage() {
  return (
    <>
      <h2 className="text-xl font-semibold">Forgot Password</h2>
      <p className="text-sm text-zinc-600 dark:text-zinc-400">
        Enter the email of your account. We&apos;ll send you a link to choose a new password.
      </p>
      <ForgotPasswordForm />
      <p className="text-center text-sm">
        <Link href={ROUTES.login} className="underline">Back to Log In</Link>
      </p>
    </>
  );
}
