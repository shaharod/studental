"use client";
import { useActionState } from "react";
import { AuthField, AuthFields, AuthSubmit } from "@/components/auth/auth-parts";
import { FormError, useFormCheck } from "@/components/ui/form";
import { setNewPassword } from "@/server/auth/account-actions";
import { useT } from "@/lib/i18n/client";

export function ResetPasswordForm({ passwordMinLength }: { passwordMinLength: number }) {
  const [state, action] = useActionState(setNewPassword, undefined);
  const check = useFormCheck();
  const t = useT();
  const R = t.auth.reset;
  return (
    <form {...check.props} suppressHydrationWarning action={action} className="flex flex-col gap-3.5">
      <AuthFields>
      <AuthField icon="lock" label={R.newPassword} name="password" type="password" autoComplete="new-password" required minLength={passwordMinLength} dir="ltr" />
      <AuthField icon="lock" label={R.again} name="confirm" type="password" autoComplete="new-password" required dir="ltr" />
      </AuthFields>
      <p className="text-footnote text-ink-2">
        {t.auth.validation.passwordRule(passwordMinLength)} {R.othersLoggedOut}
      </p>
      <FormError message={check.message ?? state?.error} />
      <AuthSubmit>{R.submit}</AuthSubmit>
    </form>
  );
}
