"use client";
/**
 * Change a patient's name and phone (synced to my other devices when sync is on).
 * A new phone that is IDENTICAL to another patient's (not just similar) is pointed out first:
 * it may be the same person (user, 2026-12-13). Saving it anyway is allowed (family members
 * can share a phone).
 * Works offline (O2): it's saved on this device at once; with sync on it's sent when back online.
 */
import { useState } from "react";
import Link from "next/link";
import { Button, Dialog } from "@/components/ui/dialog";
import { Field } from "@/components/ui/form";
import { patientRoute } from "@/lib/app-routes";
import type { LookAlikeSettings } from "@/lib/calendar/types";
import { findSamePhone, phoneDigits } from "@/lib/patients/look-alike";
import type { LocalPatients } from "./use-local-patients";
import { SAVED_WILL_SEND } from "@/lib/form-messages";

export function EditPatientDialog({
  patientId,
  code,
  local,
  lookAlike,
  onClose,
  onSaved,
}: {
  patientId: string;
  code: string;
  local: LocalPatients;
  /** Config patients.lookAlike (phone length). */
  lookAlike: LookAlikeSettings;
  onClose: () => void;
  onSaved: (message: string) => void;
}) {
  const [busy, setBusy] = useState(false);
  const saved = local.byId.get(patientId);
  const [name, setName] = useState(saved?.name ?? "");
  const [phone, setPhone] = useState(saved?.phone ?? "");
  // Only a CHANGED phone is checked, so editing just the name never asks.
  const phoneChanged = phoneDigits(phone) !== phoneDigits(saved?.phone ?? "");
  const samePhone = phoneChanged ? findSamePhone(phone, local.patients, patientId, lookAlike) : [];

  return (
    <Dialog title={`Patient ${code}`} onClose={onClose}>
      <div className="flex flex-col gap-4">
        <Field label="Patient name" value={name} onChange={(e) => setName(e.target.value)} autoComplete="off" />
        <Field label="Phone" type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} autoComplete="off" dir="ltr" />
        {samePhone.length > 0 && (
          <div role="note" aria-label="Same phone" className="flex flex-col gap-1 rounded-lg border border-zinc-400 p-3 text-sm dark:border-zinc-500">
            <p className="font-semibold">Another patient has this phone</p>
            <ul>
              {samePhone.map((p) => (
                <li key={p.patientId}>
                  <Link href={patientRoute(p.code)} className="underline">
                    {p.name || "No name yet"} · {p.code}
                  </Link>
                </li>
              ))}
            </ul>
            <p className="text-xs text-zinc-600 dark:text-zinc-400">Same person? Then use that patient instead.</p>
          </div>
        )}
        <p className="text-xs text-zinc-600 dark:text-zinc-400">
          {local.syncOnHere
            ? "Saved on this device, and sent locked to your other devices. Nobody else can read it."
            : "Saved on this device. Sent locked to your other devices once this device is added."}
        </p>
        <Button
          variant="primary"
          disabled={busy}
          onClick={async () => {
            setBusy(true);
            const { queued } = await local.save({ patientId, code, name, phone });
            onSaved(local.locked ? `${code} saved on this device. It goes to your other devices once this device is added.` : queued ? SAVED_WILL_SEND : local.syncOnHere ? `${code} saved on all your devices.` : `${code} saved on this device.`);
          }}
        >
          {samePhone.length > 0 ? "Save anyway" : "Save"}
        </Button>
      </div>
    </Dialog>
  );
}
