import type { Metadata } from "next";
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
      <>
        <h2 className="text-xl font-semibold">Choose a New Password</h2>
        <p role="status" className="text-sm text-zinc-600 dark:text-zinc-400">{RESET_LINK_NEEDED}</p>
      </>
    );
  }
  return (
    <>
      <h2 className="text-xl font-semibold">Choose a New Password</h2>
      <p className="text-sm text-zinc-600 dark:text-zinc-400" dir="ltr">{user.email}</p>
      <ResetPasswordForm passwordMinLength={appConfig.auth.passwordMinLength} />
      <NeverAskNote />
    </>
  );
}
