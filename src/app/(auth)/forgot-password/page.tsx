import type { Metadata } from "next";
import { AuthCard, AuthLink } from "@/components/auth/auth-parts";
import { ROUTES } from "@/lib/auth/routes";
import { ForgotPasswordForm } from "./forgot-password-form";

export const metadata: Metadata = { title: "Forgot Password" };

// L2: ask for a link to choose a new password. The same answer for every email (no hint which ones have an account).
export default function ForgotPasswordPage() {
  return (
    <>
      <AuthCard title="Forgot Password" text="Enter the email of your account. We'll send you a link to choose a new password.">
        <ForgotPasswordForm />
      </AuthCard>
      <AuthLink href={ROUTES.login}>Back to Log In</AuthLink>
    </>
  );
}
