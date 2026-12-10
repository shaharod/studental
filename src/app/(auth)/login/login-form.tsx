"use client";
import { useActionState } from "react";
import { Field, FormError, SubmitButton } from "@/components/ui/form";
import { signIn } from "@/server/auth/actions";

export function LoginForm() {
  // useActionState: calls the server action on submit and keeps its answer (e.g. an error).
  const [state, action] = useActionState(signIn, undefined);
  return (
    <form suppressHydrationWarning action={action} className="flex flex-col gap-4">
      <Field label="Email" name="email" type="email" autoComplete="email" required dir="ltr" />
      <Field label="Password" name="password" type="password" autoComplete="current-password" required dir="ltr" />
      <FormError message={state?.error} />
      <SubmitButton>Log in</SubmitButton>
    </form>
  );
}
