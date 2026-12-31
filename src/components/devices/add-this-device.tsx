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
import { NamesInAppCard } from "@/components/devices/names-in-app";
import { buttonClass } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/dialog";
import { CheckIcon } from "@/components/ui/icons";
import { minutesLeft } from "@/lib/partners/invite";
import { useT } from "@/lib/i18n/client";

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
  const t = useT();
  const D = t.devices;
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

  if (status.kind === "phoneBrowser") return <NamesInAppCard />;
  if (approved || (status.kind === "ready" && request)) {
    return (
      <Card className="flex flex-col gap-3 p-4">
        <p role="status" className="flex items-center gap-2 text-headline text-ink">
          {D.add.added} <CheckIcon />
        </p>
        <p className="text-subhead text-ink-2">{D.add.namesShow}</p>
        <Link href={doneHref} className={buttonClass("tinted", "small")}>{t.common.done}</Link>
      </Card>
    );
  }
  if (status.kind === "ready") {
    return <Card className="p-4"><p className="text-subhead text-ink-2">{D.add.alreadyAdded}</p></Card>;
  }
  if (status.kind === "loading") return <Card className="p-4"><p className="text-subhead text-ink-2">{t.common.loading}</p></Card>;
  if (status.kind === "error" || status.kind === "removed") {
    return <Card className="p-4"><p role="alert" className="text-subhead text-danger">{status.kind === "error" ? status.message : D.removed}</p></Card>;
  }

  // Never more than requestMin: the server's clock may run a little ahead of this device's.
  const rawLeft = request ? minutesLeft(request.expiresAtMs, now) : null;
  const left = rawLeft === null ? null : Math.min(rawLeft, requestMin);
  return (
    <Card className="flex flex-col gap-4 p-4">
      <p className="text-subhead text-ink-2">
        {D.add.howTo}
      </p>
      {request && left !== null && (
        <>
          <div
            role="img"
            aria-label={D.add.qrLabel}
            className="w-56 self-center rounded-field bg-white p-2 [&>svg]:h-auto [&>svg]:w-full"
            dangerouslySetInnerHTML={{ __html: request.qrSvg }}
          />
          <p aria-label={D.add.codeLabel} className="self-center font-mono text-title text-ink tracking-wider select-all" dir="ltr">
            {request.code}
          </p>
          <p className="self-center text-footnote text-ink-2">
            {D.add.expiresIn(left)}
          </p>
        </>
      )}
      {request && left === null && (
        <div className="flex flex-col gap-2">
          <p className="text-subhead text-ink">{D.add.expired}</p>
          <Button variant="tinted" size="small" onClick={start}>{D.add.newCode}</Button>
        </div>
      )}
      {error && <p role="alert" className="text-subhead text-danger">{error}</p>}
      <p className="text-footnote text-ink-2">
        {D.add.onlyYou}
      </p>
      <p className="text-subhead text-ink-2">
        {D.add.lostAll} <Link href={startOverHref} className="text-link">{D.titles.startOver}</Link>
      </p>
    </Card>
  );
}
