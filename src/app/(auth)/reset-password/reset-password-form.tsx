"use client";
import { useActionState } from "react";
import { AuthSubmit } from "@/components/auth/auth-parts";
import { TextField } from "@/components/ui/field";
import { FormError, useFormCheck } from "@/components/ui/form";
import { setNewPassword } from "@/server/auth/account-actions";

export function ResetPasswordForm({ passwordMinLength }: { passwordMinLength: number }) {
  const [state, action] = useActionState(setNewPassword, undefined);
  const check = useFormCheck();
  return (
    <form {...check.props} suppressHydrationWarning action={action} className="flex flex-col gap-4">
      <TextField label="New password" name="password" type="password" autoComplete="new-password" required minLength={passwordMinLength} dir="ltr" />
      <TextField label="New password again" name="confirm" type="password" autoComplete="new-password" required dir="ltr" />
      <p className="text-footnote text-ink-2">
        At least {passwordMinLength} characters, with a lowercase letter, an uppercase letter and a digit.
        Other devices logged in to your account will be logged out.
      </p>
      <FormError message={check.message ?? state?.error} />
      <AuthSubmit>Save Password</AuthSubmit>
    </form>
  );
}
