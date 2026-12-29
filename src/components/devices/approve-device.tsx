"use client";
/**
 * Approve a Device (Revision 4): on a device I already use, add a new one.
 * Scan the QR code the new device shows (camera), or type the code under it. The key is checked against
 * the secret in the QR / code on this device (never taken from the server on trust), then a confirm window, then the
 * data key is locked for the new device and sent.
 */
import Link from "next/link";
import { useState } from "react";
import { useDeviceKey } from "@/components/devices/device-key";
import { QrScanner } from "@/components/devices/qr-scanner";
import { buttonClass } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Button, Dialog } from "@/components/ui/dialog";
import { TextField } from "@/components/ui/field";
import { CheckIcon } from "@/components/ui/icons";
import type { DeviceRequest } from "@/lib/devices/types";

type Mode = "start" | "scan" | "type";

export function ApproveDevice({ doneHref }: { doneHref: string }) {
  const { status, findRequest, approve } = useDeviceKey();
  const [mode, setMode] = useState<Mode>("start");
  const [code, setCode] = useState("");
  const [found, setFound] = useState<DeviceRequest | null>(null);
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
    setFound(r.request);
  }

  async function confirm() {
    if (!found) return;
    setBusy(true);
    setError(null);
    const r = await approve(found);
    setBusy(false);
    if (!r.ok) return setError(r.error);
    setAdded(found.name);
    setFound(null);
  }

  if (status.kind === "loading") return <Card className="p-4"><p className="text-subhead text-ink-2">Loading…</p></Card>;
  if (status.kind !== "ready") {
    return (
      <Card className="p-4">
        <p role="alert" className="text-subhead text-danger">
          {status.kind === "error" ? status.message : "This device isn't added yet, so it can't approve others. Approve it first from a device you already use."}
        </p>
      </Card>
    );
  }

  if (added) {
    return (
      <Card className="flex flex-col gap-3 p-4">
        <p role="status" className="flex items-center gap-2 text-headline text-ink">
          {added} is added <CheckIcon />
        </p>
        <p className="text-subhead text-ink-2">Patient names show on it now.</p>
        <Link href={doneHref} className={buttonClass("tinted", "small")}>Done</Link>
      </Card>
    );
  }

  return (
    <Card className="flex flex-col gap-4 p-4">
      <p className="text-subhead text-ink-2">
        On the new device, log in and open Add This Device. Then scan the QR code it shows, or type the code under it.
      </p>
      {mode === "scan" ? (
        <>
          <QrScanner onText={(qr) => void find({ qr })} />
          <Button variant="tinted" size="small" onClick={() => setMode("type")}>No Camera? Type the Code</Button>
        </>
      ) : mode === "type" ? (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (code.trim()) void find({ code });
          }}
          className="flex flex-col gap-3"
        >
          <TextField
            label="Code on the new device"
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
            className="font-mono tracking-wider uppercase"
          />
          <div className="flex gap-2">
            <Button type="submit" variant="filled" size="small" disabled={busy || code.trim() === ""}>{busy && !found ? "Checking…" : "Next"}</Button>
            <Button variant="tinted" size="small" onClick={() => setMode("scan")}>Scan Instead</Button>
          </div>
        </form>
      ) : (
        <div className="flex gap-2">
          <Button variant="filled" size="small" onClick={() => setMode("scan")}>Scan QR Code</Button>
          <Button variant="tinted" size="small" onClick={() => setMode("type")}>Type the Code</Button>
        </div>
      )}
      {error && <p role="alert" className="text-subhead text-danger">{error}</p>}
      {found && (
        <Dialog title={`Add ${found.name}?`} onClose={() => !busy && setFound(null)} narrow>
          <div className="flex flex-col gap-3 text-subhead text-ink">
            <p>It will see your patient names and phone numbers.</p>
            <p className="font-medium">
              Only approve a device you&apos;re holding yourself. Studental will never ask you to approve someone else&apos;s device.
            </p>
            {error && <p role="alert" className="text-danger">{error}</p>}
            <div className="mt-2 flex justify-end gap-2">
              <Button variant="plain" onClick={() => setFound(null)} disabled={busy}>Cancel</Button>
              <Button variant="filled" onClick={confirm} disabled={busy}>Add</Button>
            </div>
          </div>
        </Dialog>
      )}
    </Card>
  );
}
