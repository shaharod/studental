"use client";
/**
 * Start Over (Revision 4 step 3): for someone whose every device is gone. This device (still waiting for
 * approval) gets a new data key and becomes the only device. Names saved before can't be opened by anyone
 * any more, so they're deleted. Asks once more in a window before doing it.
 * Then the server says what this login still needs (a stolen password alone must not be enough):
 *   an account with a passkey: a login made with it; one without: a code emailed right now.
 */
import Link from "next/link";
import { useEffect, useState } from "react";
import { useDeviceKey } from "@/components/devices/device-key";
import { Button, Dialog } from "@/components/ui/dialog";
import { Field, FormError, useFormCheck } from "@/components/ui/form";
import { CheckIcon } from "@/components/ui/icons";
import { logoutLosesChanges } from "@/lib/form-messages";
import { clearOutboxOnLogout, countWaitingOnDevice } from "@/lib/offline/outbox-logout";
import { wipeOfflineData } from "@/lib/offline/wipe";
import { turnOffOnLogout } from "@/lib/push/client";
import { signOut } from "@/server/auth/actions";
import { prepareStartOver, resendStartOverCode } from "@/server/devices/actions";

const SOMETHING_WRONG = "Something went wrong. Please try again.";

/** What the emailed code looks like (config auth.loginCode). */
type CodeSettings = { length: number; validMin: number; resendSec: number };

/** What this login still needs, once the user confirmed. */
type Needs = { step: "passkey" } | { step: "code"; maskedEmail: string };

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
      setNeeds(p.data.step === "passkey" ? { step: "passkey" } : { step: "code", maskedEmail: p.data.maskedEmail ?? "" });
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
      <div className="flex flex-col gap-3">
        <p role="status" className="flex items-center gap-2 text-lg font-semibold">
          This device is set up <CheckIcon />
        </p>
        <p className="text-sm text-zinc-600 dark:text-zinc-400">Patient names you add from now on are saved.</p>
        <Link href={doneHref} className="self-start text-sm underline">Done</Link>
      </div>
    );
  }
  // `busy`: the device turns "ready" a moment before startOver() answers; keep the window until then.
  if (!busy) {
    if (status.kind === "loading") return <p className="text-sm text-zinc-500 dark:text-zinc-400">Loading…</p>;
    if (status.kind === "ready") return <p className="text-sm text-zinc-600 dark:text-zinc-400">This device is already added.</p>;
    if (status.kind !== "needsApproval") {
      return <p role="alert" className="text-sm text-red-700 dark:text-red-300">{status.kind === "error" ? status.message : "This device was removed."}</p>;
    }
  }

  if (needs?.step === "passkey") return <PasskeyNeeded />;
  if (needs?.step === "code") {
    return <CodeStep maskedEmail={needs.maskedEmail} settings={codeSettings} busy={busy} error={error} onCode={confirmCode} />;
  }

  return (
    <div className="flex flex-col gap-4 text-sm">
      <p>
        Only do this if you no longer have any device you used before. If you still have one, go back and approve this device from it.
      </p>
      <ul className="flex list-disc flex-col gap-2 ps-5 text-zinc-600 dark:text-zinc-400">
        <li>Patient names and phone numbers saved before can&apos;t be opened any more, and are deleted for good.</li>
        <li>Patient codes, appointments, procedures and courses stay.</li>
        <li>Every other device is removed and logged out.</li>
        <li>This device becomes your only device.</li>
      </ul>
      <Button variant="danger" size="small" onClick={() => setAsking(true)}>Start Over</Button>
      {asking && (
        <Dialog title="Start Over?" onClose={() => !busy && setAsking(false)} narrow>
          <div className="flex flex-col gap-3">
            <p>Your saved patient names and phone numbers are deleted for good. This can&apos;t be undone.</p>
            {error && <p role="alert" className="text-red-700 dark:text-red-300">{error}</p>}
            <div className="mt-2 flex justify-end gap-2">
              <Button onClick={() => setAsking(false)} disabled={busy}>Cancel</Button>
              <Button variant="danger" onClick={confirm} disabled={busy}>Start Over</Button>
            </div>
          </div>
        </Dialog>
      )}
    </div>
  );
}

/** The account has a passkey: only a login made with it may start over. */
function PasskeyNeeded() {
  const [waitingCount, setWaitingCount] = useState(0);
  const [leaving, setLeaving] = useState(false);
  // Account Settings is outside the app frame: the changes waiting to send are counted on the device.
  useEffect(() => {
    void countWaitingOnDevice().then(setWaitingCount);
  }, []);
  return (
    <div className="flex flex-col gap-4 text-sm">
      <p role="status">
        Your account has a passkey, so Start Over needs a login with it. Log out, then log in with your passkey (Face ID, fingerprint or phone PIN).
      </p>
      {waitingCount > 0 && <p className="text-zinc-600 dark:text-zinc-400">{logoutLosesChanges(waitingCount)}</p>}
      {/* The same clean-up as the Account menu's Log Out. */}
      <form
        action={async () => {
          setLeaving(true);
          await turnOffOnLogout();
          await clearOutboxOnLogout();
          await wipeOfflineData();
          await signOut();
        }}
      >
        <Button type="submit" variant="primary" size="small" disabled={leaving}>Log Out</Button>
      </form>
    </div>
  );
}

/** No passkey: the code we just emailed. The email also warns the owner if it wasn't them. */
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
    <div className="flex flex-col gap-4 text-sm">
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
        <Field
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
        <Button type="submit" variant="danger" size="small" disabled={busy}>{busy ? "Starting Over…" : "Start Over"}</Button>
      </form>
      <Button size="small" onClick={resend} disabled={busy || resending || waitSec > 0}>
        {waitSec > 0 ? `Send a New Code (${waitSec})` : "Send a New Code"}
      </Button>
      {note.info && <p role="status">{note.info}</p>}
      <FormError message={note.error} />
    </div>
  );
}
