"use client";
import { useActionState, useEffect, useState, useTransition } from "react";
import { AuthButton, AuthField, AuthFields, AuthSubmit } from "@/components/auth/auth-parts";
import { Button } from "@/components/ui/button";
import { FormError, useFormCheck } from "@/components/ui/form";
import { JOIN_PARAM } from "@/lib/partners/invite";
import { cancelLoginCode, resendLoginCode, verifyLoginCode } from "@/server/auth/code-actions";
import { useT } from "@/lib/i18n/client";

export function CodeForm(props: { joinToken?: string; codeLength: number; codeWaiting: boolean; resendInSec: number; resendSec: number }) {
  const [state, action] = useActionState(verifyLoginCode, undefined);
  const check = useFormCheck();
  const T = useT();
  const C = T.auth.code;
  const [waitSec, setWaitSec] = useState(props.resendInSec);
  const [waiting, setWaiting] = useState(props.codeWaiting);
  const [resendNote, setResendNote] = useState<{ error?: string; info?: string }>({});
  const [resending, startResend] = useTransition();

  // "Send a New Code" counts down while it has to wait.
  useEffect(() => {
    if (waitSec <= 0) return;
    const t = setTimeout(() => setWaitSec((s) => s - 1), 1000);
    return () => clearTimeout(t);
  }, [waitSec]);

  function resend() {
    startResend(async () => {
      const r = await resendLoginCode();
      if (r.ok) {
        setWaiting(true);
        setWaitSec(props.resendSec);
        setResendNote({ info: C.newCodeSent });
      } else {
        setResendNote({ error: r.error });
      }
    });
  }

  const resendLabel = waitSec > 0 ? C.sendNewIn(waitSec) : C.sendNew;
  return (
    <div className="flex flex-col gap-3.5">
      {waiting && (
        <form {...check.props} suppressHydrationWarning action={action} className="flex flex-col gap-3.5">
          {props.joinToken && <input type="hidden" name={JOIN_PARAM} value={props.joinToken} />}
          <AuthFields>
          <AuthField
            icon="number"
            label={C.label}
            name="code"
            required
            dir="ltr"
            inputMode="numeric"
            autoComplete="one-time-code"
            maxLength={props.codeLength + 4}
            autoFocus
          />
          </AuthFields>
          <FormError message={check.message ?? state?.error} />
          <AuthSubmit>{C.submit}</AuthSubmit>
        </form>
      )}
      {!waiting && <p className="text-subhead text-ink">{C.expired}</p>}
      <AuthButton look="second" onClick={resend} disabled={resending || waitSec > 0}>
        {resending ? "…" : resendLabel}
      </AuthButton>
      {resendNote.info && <p role="status" className="text-center text-subhead text-ink-2">{resendNote.info}</p>}
      <FormError message={resendNote.error} />
      <form action={cancelLoginCode} className="text-center">
        <Button type="submit" variant="plain" size="small">{C.otherAccount}</Button>
      </form>
    </div>
  );
}
