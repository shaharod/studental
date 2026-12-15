"use client";
import { useActionState } from "react";
import { Field, FormError, SubmitButton, useFormCheck } from "@/components/ui/form";
import { JOIN_PARAM } from "@/lib/partners/invite";
import { signUp } from "@/server/auth/actions";

export function SignUpForm({ passwordMinLength, nameMaxLength, joinToken }: {
  passwordMinLength: number;
  nameMaxLength: number;
  joinToken?: string;
}) {
  const [state, action] = useActionState(signUp, undefined);
  const check = useFormCheck();
  return (
    <form {...check.props} suppressHydrationWarning action={action} className="flex flex-col gap-4">
      {joinToken && <input type="hidden" name={JOIN_PARAM} value={joinToken} />}
      <Field label="First name" name="firstName" autoComplete="given-name" required maxLength={nameMaxLength} />
      <Field label="Last name" name="lastName" autoComplete="family-name" required maxLength={nameMaxLength} />
      <Field label="Email" name="email" type="email" autoComplete="email" required dir="ltr" />
      <Field
        label="Password"
        name="password"
        type="password"
        autoComplete="new-password"
        required
        minLength={passwordMinLength}
        dir="ltr"
      />
      <p className="text-xs text-zinc-500">
        At least {passwordMinLength} characters, with a lowercase letter, an uppercase letter and a digit.
      </p>
      <FormError message={check.message ?? state?.error} />
      <SubmitButton>Create account</SubmitButton>
    </form>
  );
}
