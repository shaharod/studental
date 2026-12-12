"use client";
/** Change a patient's name and phone (synced to my other devices when sync is on). */
import { useState } from "react";
import { Button, Dialog } from "@/components/ui/dialog";
import { Field } from "@/components/ui/form";
import type { LocalPatients } from "./use-local-patients";

export function EditPatientDialog({
  patientId,
  code,
  local,
  onClose,
  onSaved,
}: {
  patientId: string;
  code: string;
  local: LocalPatients;
  onClose: () => void;
  onSaved: (message: string) => void;
}) {
  const saved = local.byId.get(patientId);
  const [name, setName] = useState(saved?.name ?? "");
  const [phone, setPhone] = useState(saved?.phone ?? "");

  return (
    <Dialog title={`Patient ${code}`} onClose={onClose}>
      <div className="flex flex-col gap-4">
        <Field label="Patient name" value={name} onChange={(e) => setName(e.target.value)} autoComplete="off" />
        <Field label="Phone" type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} autoComplete="off" dir="ltr" />
        <p className="text-xs text-zinc-600 dark:text-zinc-400">
          {local.syncOnHere
            ? "Saved on this device, and sent locked to your other devices. Nobody else can read it."
            : "Saved only on this device. Never sent to the server."}
        </p>
        <Button
          variant="primary"
          onClick={async () => {
            await local.save({ patientId, code, name, phone });
            onSaved(local.syncOnHere ? `${code} saved on all your devices.` : `${code} saved on this device.`);
          }}
        >
          Save
        </Button>
      </div>
    </Dialog>
  );
}
