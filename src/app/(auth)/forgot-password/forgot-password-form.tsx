"use client";
import { useActionState } from "react";
import { AuthSubmit } from "@/components/auth/auth-parts";
import { TextField } from "@/components/ui/field";
import { FormError, useFormCheck } from "@/components/ui/form";
import { requestPasswordReset } from "@/server/auth/account-actions";

export function ForgotPasswordForm() {
  const [state, action] = useActionState(requestPasswordReset, undefined);
  const check = useFormCheck();
  return (
    <form {...check.props} suppressHydrationWarning action={action} className="flex flex-col gap-4">
      <TextField label="Email" name="email" type="email" autoComplete="email" required dir="ltr" />
      <FormError message={check.message ?? state?.error} />
      <AuthSubmit>Send Link</AuthSubmit>
    </form>
  );
}
