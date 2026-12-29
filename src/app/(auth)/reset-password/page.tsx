import type { Metadata } from "next";
import { AuthCard } from "@/components/auth/auth-parts";
import { NeverAskNote } from "@/components/security/never-ask-note";
import { appConfig } from "@/config/app.config";
import { cameFromFreshResetLink, requireUser } from "@/server/auth/session";
import { ResetPasswordForm } from "./reset-password-form";
import { getT } from "@/lib/i18n/server";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getT()).auth.reset.title };
}

// L2: the password-reset link logged the person in and sent them here.
export default async function ResetPasswordPage() {
  const user = await requireUser();
  const t = await getT();
  // L6 M3: only right after a reset-email link (the action checks again).
  if (!(await cameFromFreshResetLink())) {
    return (
      <AuthCard title={t.auth.reset.title} text={<p role="status">{t.auth.reset.linkNeeded}</p>} />
    );
  }
  return (
    <AuthCard title={t.auth.reset.title} text={<span dir="ltr">{user.email}</span>}>
      <ResetPasswordForm passwordMinLength={appConfig.auth.passwordMinLength} />
      <NeverAskNote />
    </AuthCard>
  );
}
