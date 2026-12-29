import type { Metadata } from "next";
import { AuthCard } from "@/components/auth/auth-parts";
import { NeverAskNote } from "@/components/security/never-ask-note";
import { appConfig } from "@/config/app.config";
import { RESET_LINK_NEEDED } from "@/lib/auth/account-forms";
import { cameFromFreshResetLink, requireUser } from "@/server/auth/session";
import { ResetPasswordForm } from "./reset-password-form";

export const metadata: Metadata = { title: "Choose a New Password" };

// L2: the password-reset link logged the person in and sent them here.
export default async function ResetPasswordPage() {
  const user = await requireUser();
  // L6 M3: only right after a reset-email link (the action checks again).
  if (!(await cameFromFreshResetLink())) {
    return (
      <AuthCard title="Choose a New Password" text={<p role="status">{RESET_LINK_NEEDED}</p>} />
    );
  }
  return (
    <AuthCard title="Choose a New Password" text={<span dir="ltr">{user.email}</span>}>
      <ResetPasswordForm passwordMinLength={appConfig.auth.passwordMinLength} />
      <NeverAskNote />
    </AuthCard>
  );
}
