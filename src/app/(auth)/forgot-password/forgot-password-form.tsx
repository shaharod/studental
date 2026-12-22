"use client";
import { useActionState } from "react";
import { Field, FormError, SubmitButton, useFormCheck } from "@/components/ui/form";
import { requestPasswordReset } from "@/server/auth/account-actions";

export function ForgotPasswordForm() {
  const [state, action] = useActionState(requestPasswordReset, undefined);
  const check = useFormCheck();
  return (
    <form {...check.props} suppressHydrationWarning action={action} className="flex flex-col gap-4">
      <Field label="Email" name="email" type="email" autoComplete="email" required dir="ltr" />
      <FormError message={check.message ?? state?.error} />
      <SubmitButton>Send Link</SubmitButton>
    </form>
  );
}
