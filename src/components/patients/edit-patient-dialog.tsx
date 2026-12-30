"use client";
/**
 * Change a patient's name and phone (synced to my other devices when sync is on).
 * A new phone that is IDENTICAL to another patient's (not just similar) is pointed out first:
 * it may be the same person (user, 2026-12-13). Saving it anyway is allowed (family members
 * can share a phone).
 * Works offline (O2): it's saved on this device at once; with sync on it's sent when back online.
 */
import { useLayoutEffect, useState } from "react";
import Link from "next/link";
import { Button, Dialog } from "@/components/ui/dialog";
import { TextField } from "@/components/ui/field";
import { patientRoute } from "@/lib/app-routes";
import type { LookAlikeSettings } from "@/lib/calendar/types";
import { findSamePhone, phoneDigits } from "@/lib/patients/look-alike";
import type { LocalPatients } from "./use-local-patients";
import { useT } from "@/lib/i18n/client";

/** The two fields of the window. */
export type EditField = "name" | "phone";

export function EditPatientDialog({
  patientId,
  code,
  local,
  lookAlike,
  startAt,
  onClose,
  onSaved,
}: {
  patientId: string;
  code: string;
  local: LocalPatients;
  /** Config patients.lookAlike (phone length). */
  lookAlike: LookAlikeSettings;
  /** The field the cursor starts in. */
  startAt: EditField;
  onClose: () => void;
  onSaved: (message: string) => void;
}) {
  const t = useT();
  const P = t.patients;
  const [busy, setBusy] = useState(false);
  const saved = local.byId.get(patientId);
  const [name, setName] = useState(saved?.name ?? "");
  const [phone, setPhone] = useState(saved?.phone ?? "");
  // Only a CHANGED phone is checked, so editing just the name never asks.
  const phoneChanged = phoneDigits(phone) !== phoneDigits(saved?.phone ?? "");
  const samePhone = phoneChanged ? findSamePhone(phone, local.patients, patientId, lookAlike) : [];

  // The field is focused by autoFocus; the cursor goes to its end (Chrome puts it at the start).
  useLayoutEffect(() => {
    const field = document.activeElement;
    if (field instanceof HTMLInputElement) field.setSelectionRange(field.value.length, field.value.length);
  }, []);

  return (
    <Dialog title={P.patientCode(code)} onClose={onClose}>
      <div className="flex flex-col gap-4">
        <TextField label={P.name} value={name} onChange={(e) => setName(e.target.value)} autoComplete="off" autoFocus={startAt === "name"} />
        <TextField label={P.phone} type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} autoComplete="off" autoFocus={startAt === "phone"} dir="ltr" />
        {samePhone.length > 0 && (
          <div role="note" aria-label={P.edit.samePhoneLabel} className="flex flex-col gap-1 rounded-field bg-surface-2 p-3 text-subhead text-ink">
            <p className="font-semibold">{P.edit.samePhone}</p>
            <ul>
              {samePhone.map((p) => (
                <li key={p.patientId}>
                  <Link href={patientRoute(p.code)} className="inline-flex min-h-11 items-center text-link">
                    {p.name || P.noNameYet} · <bdi dir="ltr">{p.code}</bdi>
                  </Link>
                </li>
              ))}
            </ul>
            <p className="text-footnote text-ink-2">{P.edit.samePerson}</p>
          </div>
        )}
        <p className="text-footnote text-ink-2">
          {local.syncOnHere ? P.savedSynced : P.savedNotSynced}
        </p>
        <Button
          variant="filled"
          disabled={busy}
          onClick={async () => {
            setBusy(true);
            const { queued } = await local.save({ patientId, code, name, phone });
            onSaved(local.locked ? P.edit.savedLocked(code) : queued ? t.offline.savedWillSend : local.syncOnHere ? P.edit.savedAll(code) : P.edit.savedHere(code));
          }}
        >
          {samePhone.length > 0 ? P.edit.saveAnyway : t.common.save}
        </Button>
      </div>
    </Dialog>
  );
}
