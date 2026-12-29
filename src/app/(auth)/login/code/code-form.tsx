"use client";
import { useActionState, useEffect, useState, useTransition } from "react";
import { AuthSubmit } from "@/components/auth/auth-parts";
import { Button } from "@/components/ui/button";
import { TextField } from "@/components/ui/field";
import { FormError, useFormCheck } from "@/components/ui/form";
import { JOIN_PARAM } from "@/lib/partners/invite";
import { cancelLoginCode, resendLoginCode, verifyLoginCode } from "@/server/auth/code-actions";

export function CodeForm(props: { joinToken?: string; codeLength: number; codeWaiting: boolean; resendInSec: number; resendSec: number }) {
  const [state, action] = useActionState(verifyLoginCode, undefined);
  const check = useFormCheck();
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
        setResendNote({ info: "A new code is on its way." });
      } else {
        setResendNote({ error: r.error });
      }
    });
  }

  const resendLabel = waitSec > 0 ? `Send a New Code (${waitSec})` : "Send a New Code";
  return (
    <div className="flex flex-col gap-4">
      {waiting && (
        <form {...check.props} suppressHydrationWarning action={action} className="flex flex-col gap-4">
          {props.joinToken && <input type="hidden" name={JOIN_PARAM} value={props.joinToken} />}
          <TextField
            label="Code"
            name="code"
            required
            dir="ltr"
            inputMode="numeric"
            autoComplete="one-time-code"
            maxLength={props.codeLength + 4}
            autoFocus
          />
          <FormError message={check.message ?? state?.error} />
          <AuthSubmit>Continue</AuthSubmit>
        </form>
      )}
      {!waiting && <p className="text-subhead text-ink">The code has expired or was used up. Send a new one.</p>}
      <Button variant="tinted" onClick={resend} disabled={resending || waitSec > 0}>
        {resending ? "…" : resendLabel}
      </Button>
      {resendNote.info && <p role="status" className="text-center text-subhead text-ink-2">{resendNote.info}</p>}
      <FormError message={resendNote.error} />
      <form action={cancelLoginCode} className="text-center">
        <Button type="submit" variant="plain" size="small">Use a different account</Button>
      </form>
    </div>
  );
}
