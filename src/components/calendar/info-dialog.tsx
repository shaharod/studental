"use client";
/** A short message with an OK button. Nothing else happens. */
import { useT } from "@/lib/i18n/client";
import { Button, Dialog } from "@/components/ui/dialog";

export function InfoDialog({ title, message, onClose }: { title: string; message: string; onClose: () => void }) {
  const t = useT();
  return (
    <Dialog title={title} onClose={onClose}>
      <div className="flex flex-col gap-4">
        <p role="status" className="text-sm">{message}</p>
        <Button variant="filled" onClick={onClose}>{t.common.ok}</Button>
      </div>
    </Dialog>
  );
}
