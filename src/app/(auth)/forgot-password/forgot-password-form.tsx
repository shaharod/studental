"use client";
import { useActionState } from "react";
import { AuthField, AuthFields, AuthSubmit } from "@/components/auth/auth-parts";
import { FormError, useFormCheck } from "@/components/ui/form";
import { requestPasswordReset } from "@/server/auth/account-actions";
import { useT } from "@/lib/i18n/client";

export function ForgotPasswordForm() {
  const [state, action] = useActionState(requestPasswordReset, undefined);
  const check = useFormCheck();
  const t = useT();
  return (
    <form {...check.props} suppressHydrationWarning action={action} className="flex flex-col gap-3.5">
      <AuthFields>
      <AuthField icon="envelope" label={t.auth.email} name="email" type="email" autoComplete="email" required dir="ltr" defaultValue={state?.email} />
      </AuthFields>
      <FormError message={check.message ?? state?.error} />
      <AuthSubmit>{t.auth.forgot.submit}</AuthSubmit>
    </form>
  );
}
