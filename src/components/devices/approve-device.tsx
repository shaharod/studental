"use client";
/**
 * Approve a Device (Revision 4): on a device I already use, add a new one.
 * Scan the QR code the new device shows (camera), or type the code under it. The key is checked against
 * the QR / code on this device (never taken from the server on trust), then a confirm window, then the
 * data key is locked for the new device and sent.
 */
import Link from "next/link";
import { useState } from "react";
import { useDeviceKey } from "@/components/devices/device-key";
import { QrScanner } from "@/components/devices/qr-scanner";
import { Button, Dialog } from "@/components/ui/dialog";
import { CheckIcon } from "@/components/ui/icons";
import { shortCode, type CodeFormat } from "@/lib/devices/device-crypto";
import type { DeviceRequest } from "@/lib/devices/types";

type Mode = "start" | "scan" | "type";

export function ApproveDevice({ doneHref, codeFormat }: { doneHref: string; codeFormat: CodeFormat }) {
  const { status, findRequest, approve } = useDeviceKey();
  const [mode, setMode] = useState<Mode>("start");
  const [code, setCode] = useState("");
  const [found, setFound] = useState<{ request: DeviceRequest; code: string } | null>(null);
  const [added, setAdded] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function find(input: { code: string } | { qr: string }) {
    setBusy(true);
    setError(null);
    const r = await findRequest(input);
    setBusy(false);
    if (!r.ok) {
      setError(r.error);
      if ("qr" in input) setMode("start");
      return;
    }
    // The code made HERE from the request's key: the user checks it against the other screen.
    setFound({ request: r.request, code: await shortCode(r.request.publicKey, codeFormat) });
  }

  async function confirm() {
    if (!found) return;
    setBusy(true);
    setError(null);
    const r = await approve(found.request);
    setBusy(false);
    if (!r.ok) return setError(r.error);
    setAdded(found.request.name);
    setFound(null);
  }

  if (status.kind === "loading") return <p className="text-sm text-zinc-500 dark:text-zinc-400">Loading…</p>;
  if (status.kind !== "ready") {
    return (
      <p role="alert" className="text-sm text-red-700 dark:text-red-300">
        {status.kind === "error" ? status.message : "This device isn't added yet, so it can't approve others. Approve it first from a device you already use."}
      </p>
    );
  }

  if (added) {
    return (
      <div className="flex flex-col gap-3">
        <p role="status" className="flex items-center gap-2 text-lg font-semibold">
          {added} is added <CheckIcon />
        </p>
        <p className="text-sm text-zinc-600 dark:text-zinc-400">Patient names show on it now.</p>
        <Link href={doneHref} className="self-start text-sm underline">Done</Link>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      <p className="text-sm text-zinc-600 dark:text-zinc-400">
        On the new device, log in and open Add This Device. Then scan the QR code it shows, or type the code under it.
      </p>
      {mode === "scan" ? (
        <>
          <QrScanner onText={(qr) => void find({ qr })} />
          <Button size="small" onClick={() => setMode("type")}>No Camera? Type the Code</Button>
        </>
      ) : mode === "type" ? (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (code.trim()) void find({ code });
          }}
          className="flex flex-col gap-3"
        >
          <label className="flex flex-col gap-1 text-sm">
            <span className="font-medium">Code on the new device</span>
            <input
              value={code}
              onChange={(e) => {
                setCode(e.target.value);
                setError(null);
              }}
              required
              autoFocus
              autoComplete="off"
              autoCapitalize="characters"
              spellCheck={false}
              dir="ltr"
              placeholder="ABCDE-FGHJK"
              className="rounded-lg border border-zinc-300 px-3 py-2 font-mono text-lg tracking-wider uppercase dark:border-zinc-700 dark:bg-zinc-900"
            />
          </label>
          <div className="flex gap-2">
            <Button type="submit" variant="primary" size="small" disabled={busy || code.trim() === ""}>Next</Button>
            <Button size="small" onClick={() => setMode("scan")}>Scan Instead</Button>
          </div>
        </form>
      ) : (
        <div className="flex gap-2">
          <Button variant="primary" size="small" onClick={() => setMode("scan")}>Scan QR Code</Button>
          <Button size="small" onClick={() => setMode("type")}>Type the Code</Button>
        </div>
      )}
      {error && <p role="alert" className="text-sm text-red-700 dark:text-red-300">{error}</p>}
      {found && (
        <Dialog title={`Add ${found.request.name}?`} onClose={() => !busy && setFound(null)} narrow>
          <div className="flex flex-col gap-3 text-sm">
            <p>It will see your patient names and phone numbers.</p>
            <p>
              Check the other screen shows:{" "}
              <span aria-label="Code to check" className="font-mono font-semibold tracking-wider whitespace-nowrap" dir="ltr">
                {found.code}
              </span>
            </p>
            <p className="font-medium">
              Only approve a device you&apos;re holding yourself. Studental will never ask you to approve someone else&apos;s device.
            </p>
            {error && <p role="alert" className="text-red-700 dark:text-red-300">{error}</p>}
            <div className="mt-2 flex justify-end gap-2">
              <Button onClick={() => setFound(null)} disabled={busy}>Cancel</Button>
              <Button variant="primary" onClick={confirm} disabled={busy}>Add</Button>
            </div>
          </div>
        </Dialog>
      )}
    </div>
  );
}
