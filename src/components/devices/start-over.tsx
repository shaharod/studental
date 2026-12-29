"use client";
/**
 * Start Over (Revision 4 step 3): for someone whose every device is gone. This device (still waiting for
 * approval) gets a new data key and becomes the only device. Names saved before can't be opened by anyone
 * any more, so they're deleted. Asks once more in a window before doing it.
 * Then a code is emailed right now (a stolen password alone must not be enough); the email also warns the
 * owner. Everyone needs it, passkey or not (a passkey is only for logging in).
 */
import Link from "next/link";
import { useEffect, useState } from "react";
import { useDeviceKey } from "@/components/devices/device-key";
import { buttonClass } from "@/components/ui/button";
import { Card, CardRow } from "@/components/ui/card";
import { Button, Dialog } from "@/components/ui/dialog";
import { TextField } from "@/components/ui/field";
import { FormError, useFormCheck } from "@/components/ui/form";
import { CheckIcon } from "@/components/ui/icons";
import { prepareStartOver, resendStartOverCode } from "@/server/devices/actions";

const SOMETHING_WRONG = "Something went wrong. Please try again.";

/** What the emailed code looks like (config auth.loginCode). */
type CodeSettings = { length: number; validMin: number; resendSec: number };

/** What this login still needs, once the user confirmed. */
type Needs = { step: "code"; maskedEmail: string };

export function StartOver({ doneHref, codeSettings }: { doneHref: string; codeSettings: CodeSettings }) {
  const { status, startOver } = useDeviceKey();
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [needs, setNeeds] = useState<Needs | null>(null);
  const [error, setError] = useState<string | null>(null);

  /** Starts over; true = done. */
  async function run(code?: string): Promise<boolean> {
    const r = await startOver(code).catch(() => ({ ok: false as const, error: SOMETHING_WRONG }));
    if (!r.ok) setError(r.error);
    else setDone(true);
    return r.ok;
  }

  async function confirm() {
    setBusy(true);
    setError(null);
    const p = await prepareStartOver().catch(() => ({ ok: false as const, error: SOMETHING_WRONG }));
    if (!p.ok) setError(p.error);
    else if (p.data.step === "ready") {
      if (await run()) setAsking(false);
    } else {
      setNeeds({ step: "code", maskedEmail: p.data.maskedEmail ?? "" });
      setAsking(false);
    }
    setBusy(false);
  }

  async function confirmCode(code: string) {
    setBusy(true);
    setError(null);
    await run(code);
    setBusy(false);
  }

  if (done) {
    return (
      <Card className="flex flex-col gap-3 p-4">
        <p role="status" className="flex items-center gap-2 text-headline text-ink">
          This device is set up <CheckIcon />
        </p>
        <p className="text-subhead text-ink-2">Patient names you add from now on are saved.</p>
        <Link href={doneHref} className={buttonClass("tinted", "small")}>Done</Link>
      </Card>
    );
  }
  // `busy`: the device turns "ready" a moment before startOver() answers; keep the window until then.
  if (!busy) {
    if (status.kind === "loading") return <Card className="p-4"><p className="text-subhead text-ink-2">Loading…</p></Card>;
    if (status.kind === "ready") return <Card className="p-4"><p className="text-subhead text-ink-2">This device is already added.</p></Card>;
    if (status.kind !== "needsApproval") {
      return <Card className="p-4"><p role="alert" className="text-subhead text-danger">{status.kind === "error" ? status.message : "This device was removed."}</p></Card>;
    }
  }

  if (needs?.step === "code") {
    return <CodeStep maskedEmail={needs.maskedEmail} settings={codeSettings} busy={busy} error={error} onCode={confirmCode} />;
  }

  return (
    <div className="flex flex-col gap-5">
      <Card className="flex flex-col gap-4 p-4 text-subhead text-ink">
        <p>
          Only do this if you no longer have any device you used before. If you still have one, go back and approve this device from it.
        </p>
        <ul className="flex list-disc flex-col gap-2 ps-5 text-ink-2">
          <li>Patient names and phone numbers saved before can&apos;t be opened any more, and are deleted for good.</li>
          <li>Patient codes, appointments, procedures and courses stay.</li>
          <li>Every other device is removed and logged out.</li>
          <li>This device becomes your only device.</li>
        </ul>
      </Card>
      <Card>
        <CardRow label="Start Over" danger onClick={() => setAsking(true)} />
      </Card>
      {asking && (
        <Dialog title="Start Over?" onClose={() => !busy && setAsking(false)} narrow>
          <div className="flex flex-col gap-3">
            <p>Your saved patient names and phone numbers are deleted for good. This can&apos;t be undone.</p>
            {error && <p role="alert" className="text-danger">{error}</p>}
            <div className="mt-2 flex justify-end gap-2">
              <Button variant="plain" onClick={() => setAsking(false)} disabled={busy}>Cancel</Button>
              <Button variant="destructive" onClick={confirm} disabled={busy}>Start Over</Button>
            </div>
          </div>
        </Dialog>
      )}
    </div>
  );
}

/** The code we just emailed. The email also warns the owner if it wasn't them. */
function CodeStep({
  maskedEmail,
  settings,
  busy,
  error,
  onCode,
}: {
  maskedEmail: string;
  settings: CodeSettings;
  busy: boolean;
  error: string | null;
  onCode: (code: string) => void;
}) {
  const check = useFormCheck();
  const [waitSec, setWaitSec] = useState(settings.resendSec);
  const [resending, setResending] = useState(false);
  const [note, setNote] = useState<{ error?: string; info?: string }>({});

  // "Send a New Code" counts down while it has to wait.
  useEffect(() => {
    if (waitSec <= 0) return;
    const t = setTimeout(() => setWaitSec((s) => s - 1), 1000);
    return () => clearTimeout(t);
  }, [waitSec]);

  async function resend() {
    setResending(true);
    setNote({});
    const r = await resendStartOverCode().catch(() => ({ ok: false as const, error: SOMETHING_WRONG }));
    setResending(false);
    if (!r.ok) return setNote({ error: r.error });
    setNote({ info: "A new code is on its way." });
    setWaitSec(settings.resendSec);
  }

  return (
    <Card className="flex flex-col gap-4 p-4 text-subhead text-ink">
      <p>
        We emailed a code to <span dir="ltr">{maskedEmail}</span>. It works for {settings.validMin} minutes. Check the spam folder too.
      </p>
      <form
        {...check.props}
        onSubmit={(e) => {
          e.preventDefault();
          onCode(String(new FormData(e.currentTarget).get("code") ?? ""));
        }}
        className="flex flex-col gap-4"
      >
        <TextField
          label="Code"
          name="code"
          required
          dir="ltr"
          inputMode="numeric"
          autoComplete="one-time-code"
          maxLength={settings.length + 4} // room for spaces, like the login code
          autoFocus
        />
        <FormError message={check.message ?? error ?? undefined} />
        <Button type="submit" variant="destructive" size="small" disabled={busy}>{busy ? "Starting Over…" : "Start Over"}</Button>
      </form>
      <Button variant="tinted" size="small" onClick={resend} disabled={busy || resending || waitSec > 0}>
        {waitSec > 0 ? `Send a New Code (${waitSec})` : "Send a New Code"}
      </Button>
      {note.info && <p role="status">{note.info}</p>}
      <FormError message={note.error} />
    </Card>
  );
}
