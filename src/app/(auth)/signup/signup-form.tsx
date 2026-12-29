"use client";
import Link from "next/link";
import { useActionState } from "react";
import { CONSENT_FIELD } from "@/lib/auth/account-constants";
import { AuthSubmit } from "@/components/auth/auth-parts";
import { TextField } from "@/components/ui/field";
import { FormError, RequiredMark, useFormCheck } from "@/components/ui/form";
import { JOIN_PARAM } from "@/lib/partners/invite";
import { signUp } from "@/server/auth/actions";

export function SignUpForm({ passwordMinLength, nameMaxLength, joinToken, legalHrefs }: {
  passwordMinLength: number;
  nameMaxLength: number;
  joinToken?: string;
  legalHrefs: { privacy: string; terms: string };
}) {
  const [state, action] = useActionState(signUp, undefined);
  const check = useFormCheck();
  return (
    <form {...check.props} suppressHydrationWarning action={action} className="flex flex-col gap-4">
      {joinToken && <input type="hidden" name={JOIN_PARAM} value={joinToken} />}
      <TextField label="First name" name="firstName" autoComplete="given-name" required maxLength={nameMaxLength} />
      <TextField label="Last name" name="lastName" autoComplete="family-name" required maxLength={nameMaxLength} />
      <TextField label="Email" name="email" type="email" autoComplete="email" required dir="ltr" />
      <TextField
        label="Password"
        name="password"
        type="password"
        autoComplete="new-password"
        required
        minLength={passwordMinLength}
        dir="ltr"
      />
      <p className="-mt-2 text-footnote text-ink-2">
        At least {passwordMinLength} characters, with a lowercase letter, an uppercase letter and a digit.
      </p>
      {/* L3: required; the server saves the version and the time. */}
      <label className="flex items-start gap-3 text-subhead text-ink">
        <input type="checkbox" name={CONSENT_FIELD} required className="size-5 shrink-0 accent-accent" suppressHydrationWarning />
        <span>
          I accept the{" "}
          <Link href={legalHrefs.privacy} target="_blank" className="text-accent">Privacy Policy</Link> and{" "}
          <Link href={legalHrefs.terms} target="_blank" className="text-accent">Terms</Link>
          <RequiredMark />
        </span>
      </label>
      <FormError message={check.message ?? state?.error} />
      <AuthSubmit>Create account</AuthSubmit>
    </form>
  );
}
