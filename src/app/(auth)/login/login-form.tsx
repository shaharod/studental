"use client";
import { useActionState } from "react";
import { AuthSubmit } from "@/components/auth/auth-parts";
import { TextField } from "@/components/ui/field";
import { FormError, useFormCheck } from "@/components/ui/form";
import { JOIN_PARAM } from "@/lib/partners/invite";
import { signIn } from "@/server/auth/actions";
import { useT } from "@/lib/i18n/client";

export function LoginForm({ joinToken }: { joinToken?: string }) {
  // useActionState: calls the server action on submit and keeps its answer (e.g. an error).
  const [state, action] = useActionState(signIn, undefined);
  const check = useFormCheck();
  const t = useT();
  return (
    <form {...check.props} suppressHydrationWarning action={action} className="flex flex-col gap-4">
      {joinToken && <input type="hidden" name={JOIN_PARAM} value={joinToken} />}
      <TextField label={t.auth.email} name="email" type="email" autoComplete="email" required dir="ltr" />
      <TextField label={t.auth.password} name="password" type="password" autoComplete="current-password" required dir="ltr" />
      <FormError message={check.message ?? state?.error} />
      <AuthSubmit>{t.auth.login.submit}</AuthSubmit>
    </form>
  );
}
