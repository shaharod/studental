"use client";
import Link from "next/link";
import { useActionState } from "react";
import { CONSENT_FIELD } from "@/lib/auth/account-constants";
import { AuthField, AuthFields, AuthSubmit } from "@/components/auth/auth-parts";
import { FormError, RequiredMark, useFormCheck } from "@/components/ui/form";
import { JOIN_PARAM } from "@/lib/partners/invite";
import { signUp } from "@/server/auth/actions";
import { useT } from "@/lib/i18n/client";

export function SignUpForm({ passwordMinLength, nameMaxLength, joinToken, legalHrefs, namesOn }: {
  passwordMinLength: number;
  nameMaxLength: number;
  joinToken?: string;
  legalHrefs: { privacy: string; terms: string };
  /** config patients.namesOn: while off, the box also promises to write no patient details. */
  namesOn: boolean;
}) {
  const [state, action] = useActionState(signUp, undefined);
  const check = useFormCheck();
  const t = useT();
  const S = t.auth.signup;
  return (
    <form {...check.props} suppressHydrationWarning action={action} className="flex flex-col gap-3.5">
      {joinToken && <input type="hidden" name={JOIN_PARAM} value={joinToken} />}
      <AuthFields>
      <AuthField icon="person" label={S.firstName} name="firstName" autoComplete="given-name" required maxLength={nameMaxLength} />
      <AuthField icon="person" label={S.lastName} name="lastName" autoComplete="family-name" required maxLength={nameMaxLength} />
      <AuthField icon="envelope" label={t.auth.email} name="email" type="email" autoComplete="email" required dir="ltr" />
      <AuthField
        icon="lock"
        label={t.auth.password}
        name="password"
        type="password"
        autoComplete="new-password"
        required
        minLength={passwordMinLength}
        dir="ltr"
      />
      </AuthFields>
      <p className="-mt-2 text-footnote text-ink-2">
        {t.auth.validation.passwordRule(passwordMinLength)}
      </p>
      {/* L3: required; the server saves the version and the time. */}
      <label className="flex items-start gap-3 text-subhead text-ink">
        <input type="checkbox" name={CONSENT_FIELD} required className="size-5 shrink-0 accent-accent" suppressHydrationWarning />
        <span>
          {S.acceptBefore}
          <Link href={legalHrefs.privacy} target="_blank" className="text-link">{S.privacy}</Link>
          {S.and}
          <Link href={legalHrefs.terms} target="_blank" className="text-link">{S.terms}</Link>
          {!namesOn && `. ${t.legal.noDetailsRule}`}
          <RequiredMark />
        </span>
      </label>
      <FormError message={check.message ?? state?.error} />
      <AuthSubmit>{S.submit}</AuthSubmit>
    </form>
  );
}
