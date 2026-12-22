import type { Metadata } from "next";
import { NeverAskNote } from "@/components/security/never-ask-note";
import { appConfig } from "@/config/app.config";
import { requireUser } from "@/server/auth/session";
import { ResetPasswordForm } from "./reset-password-form";

export const metadata: Metadata = { title: "Choose a New Password" };

// L2: the password-reset link logged the person in and sent them here.
export default async function ResetPasswordPage() {
  const user = await requireUser();
  return (
    <>
      <h2 className="text-xl font-semibold">Choose a New Password</h2>
      <p className="text-sm text-zinc-600 dark:text-zinc-400" dir="ltr">{user.email}</p>
      <ResetPasswordForm passwordMinLength={appConfig.auth.passwordMinLength} />
      <NeverAskNote />
    </>
  );
}
