"use client";
import { useActionState } from "react";
import { usePasskeysSupported } from "@/components/auth/use-passkeys-supported";
import { AuthField, AuthFields, AuthSubmit } from "@/components/auth/auth-parts";
import { FormError, useFormCheck } from "@/components/ui/form";
import { JOIN_PARAM } from "@/lib/partners/invite";
import { signIn } from "@/server/auth/actions";
import { useT } from "@/lib/i18n/client";

export function LoginForm({ joinToken }: { joinToken?: string }) {
  // useActionState: calls the server action on submit and keeps its answer (e.g. an error).
  const [state, action] = useActionState(signIn, undefined);
  const check = useFormCheck();
  const t = useT();
  // Without passkeys here, this is the page's main button.
  const passkeys = usePasskeysSupported();
  return (
    <form {...check.props} suppressHydrationWarning action={action} className="flex flex-col gap-3.5">
      {joinToken && <input type="hidden" name={JOIN_PARAM} value={joinToken} />}
      <AuthFields>
      <AuthField icon="envelope" label={t.auth.email} name="email" type="email" autoComplete="email" required dir="ltr" />
      <AuthField icon="lock" label={t.auth.password} name="password" type="password" autoComplete="current-password" required dir="ltr" />
      </AuthFields>
      <FormError message={check.message ?? state?.error} />
      <AuthSubmit look={passkeys ? "second" : "main"}>{t.auth.login.submit}</AuthSubmit>
    </form>
  );
}
