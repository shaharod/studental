import type { Metadata } from "next";
import { AuthCard, AuthLink } from "@/components/auth/auth-parts";
import { ROUTES } from "@/lib/auth/routes";
import { ForgotPasswordForm } from "./forgot-password-form";
import { getT } from "@/lib/i18n/server";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getT()).auth.forgot.title };
}

// L2: ask for a link to choose a new password. The same answer for every email (no hint which ones have an account).
export default async function ForgotPasswordPage() {
  const t = await getT();
  return (
    <>
      <AuthCard title={t.auth.forgot.title} text={t.auth.forgot.text}>
        <ForgotPasswordForm />
      </AuthCard>
      <AuthLink href={ROUTES.login}>{t.auth.checkEmail.backToLogin}</AuthLink>
    </>
  );
}
