"use client";
/** Login step 2: the code from the authenticator app. */
import { useActionState } from "react";
import { Field, FormError, SubmitButton } from "@/components/ui/form";
import { signOut, verifyTotp } from "@/server/auth/actions";

export default function VerifyPage() {
  const [state, action] = useActionState(verifyTotp, undefined);
  return (
    <div className="flex flex-col gap-4">
      <h2 className="text-xl font-semibold">Enter Your Code</h2>
      <p className="text-sm text-zinc-600 dark:text-zinc-400">Open your authenticator app and enter the 6-digit code.</p>
      <form suppressHydrationWarning action={action} className="flex flex-col gap-4">
        <Field
          label="6-digit code"
          name="code"
          inputMode="numeric"
          autoComplete="one-time-code"
          required
          autoFocus
          dir="ltr"
        />
        <FormError message={state?.error} />
        <SubmitButton>Continue</SubmitButton>
      </form>
      <form suppressHydrationWarning action={signOut} className="text-center">
        <button type="submit" className="text-sm underline">
          Log out
        </button>
      </form>
    </div>
  );
}
