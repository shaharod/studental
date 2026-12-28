"use client";
/**
 * Add This Device (Revision 4): a new device asks to be added. It shows a QR code holding its PUBLIC key
 * and a one-time secret, a short one-time code (no camera), and how long they work.
 * A device I already use scans it (or types the code) under My Devices → Approve a Device.
 * While open, it checks every devices.approvalCheckSec seconds whether it was approved.
 */
import Link from "next/link";
import QRCode from "qrcode";
import { useCallback, useEffect, useRef, useState } from "react";
import { useDeviceKey } from "@/components/devices/device-key";
import { Button } from "@/components/ui/dialog";
import { CheckIcon } from "@/components/ui/icons";
import { minutesLeft } from "@/lib/partners/invite";

type Request = { qrSvg: string; code: string; expiresAtMs: number };

export function AddThisDevice({
  approvalCheckSec,
  requestMin,
  doneHref,
  startOverHref,
}: {
  approvalCheckSec: number;
  requestMin: number;
  doneHref: string;
  startOverHref: string;
}) {
  const { status, startApproval, checkApproved } = useDeviceKey();
  const [request, setRequest] = useState<Request | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const [approved, setApproved] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const started = useRef(false);

  const start = useCallback(async () => {
    setError(null);
    const r = await startApproval();
    if (!r.ok) return setError(r.error);
    const qrSvg = await QRCode.toString(r.qr, { type: "svg", margin: 1, errorCorrectionLevel: "M" });
    setRequest({ qrSvg, code: r.code, expiresAtMs: Date.parse(r.expiresAt) });
    setNow(Date.now());
  }, [startApproval]);

  // One request when the device is known to need approval (the ref stops a second one in React's development double run).
  useEffect(() => {
    if (status.kind !== "needsApproval" || started.current) return;
    started.current = true;
    void start();
  }, [status.kind, start]);

  // Approved yet? (and the minutes left, refreshed at the same time)
  useEffect(() => {
    if (!request || approved) return;
    const timer = window.setInterval(async () => {
      setNow(Date.now());
      if (Date.now() >= request.expiresAtMs) return;
      if (await checkApproved()) setApproved(true);
    }, approvalCheckSec * 1000);
    return () => window.clearInterval(timer);
  }, [request, approved, approvalCheckSec, checkApproved]);

  if (approved || (status.kind === "ready" && request)) {
    return (
      <div className="flex flex-col gap-3">
        <p role="status" className="flex items-center gap-2 text-lg font-semibold">
          This device is added <CheckIcon />
        </p>
        <p className="text-sm text-zinc-600 dark:text-zinc-400">Patient names show here now.</p>
        <Link href={doneHref} className="self-start text-sm underline">Done</Link>
      </div>
    );
  }
  if (status.kind === "ready") {
    return <p className="text-sm text-zinc-600 dark:text-zinc-400">This device is already added. Patient names show here.</p>;
  }
  if (status.kind === "loading") return <p className="text-sm text-zinc-500 dark:text-zinc-400">Loading…</p>;
  if (status.kind === "error" || status.kind === "removed") {
    return <p role="alert" className="text-sm text-red-700 dark:text-red-300">{status.kind === "error" ? status.message : "This device was removed."}</p>;
  }

  // Never more than requestMin: the server's clock may run a little ahead of this device's.
  const rawLeft = request ? minutesLeft(request.expiresAtMs, now) : null;
  const left = rawLeft === null ? null : Math.min(rawLeft, requestMin);
  return (
    <div className="flex flex-col gap-4">
      <p className="text-sm text-zinc-600 dark:text-zinc-400">
        Patient names are locked on this device. To unlock them, approve it from a device you already use:
        Account Settings → My Devices → Approve a Device. Then scan this code, or type the code under it.
      </p>
      {request && left !== null && (
        <>
          <div
            role="img"
            aria-label="QR code to approve this device"
            className="w-56 self-center rounded-lg bg-white p-2 [&>svg]:h-auto [&>svg]:w-full"
            dangerouslySetInnerHTML={{ __html: request.qrSvg }}
          />
          <p aria-label="Device code" className="self-center font-mono text-2xl font-semibold tracking-wider select-all" dir="ltr">
            {request.code}
          </p>
          <p className="self-center text-xs text-zinc-500 italic dark:text-zinc-400">
            Expires in {left === 1 ? "1 minute" : `${left} minutes`}. This screen moves on by itself once it&apos;s approved.
          </p>
        </>
      )}
      {request && left === null && (
        <div className="flex flex-col gap-2">
          <p className="text-sm">This code has expired.</p>
          <Button size="small" onClick={start}>New Code</Button>
        </div>
      )}
      {error && <p role="alert" className="text-sm text-red-700 dark:text-red-300">{error}</p>}
      <p className="text-xs text-zinc-500 dark:text-zinc-400">
        Only you approve your devices. Studental will never ask you to send this code to anyone.
      </p>
      <p className="text-sm text-zinc-600 dark:text-zinc-400">
        Lost every device you used before? <Link href={startOverHref} className="underline">Start Over</Link>
      </p>
    </div>
  );
}
