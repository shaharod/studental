"use client";
import { useActionState } from "react";
import { Field, FormError, SubmitButton, useFormCheck } from "@/components/ui/form";
import { JOIN_PARAM } from "@/lib/partners/invite";
import { signIn } from "@/server/auth/actions";

export function LoginForm({ joinToken }: { joinToken?: string }) {
  // useActionState: calls the server action on submit and keeps its answer (e.g. an error).
  const [state, action] = useActionState(signIn, undefined);
  const check = useFormCheck();
  return (
    <form {...check.props} suppressHydrationWarning action={action} className="flex flex-col gap-4">
      {joinToken && <input type="hidden" name={JOIN_PARAM} value={joinToken} />}
      <Field label="Email" name="email" type="email" autoComplete="email" required dir="ltr" />
      <Field label="Password" name="password" type="password" autoComplete="current-password" required dir="ltr" />
      <FormError message={check.message ?? state?.error} />
      <SubmitButton>Log in</SubmitButton>
    </form>
  );
}
