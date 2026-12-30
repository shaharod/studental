"use client";
/** A short message with an OK button. Nothing else happens. */
import { useT } from "@/lib/i18n/client";
import { Button } from "@/components/ui/button";
import { Window } from "@/components/ui/window";

export function InfoDialog({ title, message, onClose }: { title: string; message: string; onClose: () => void }) {
  const t = useT();
  return (
    <Window title={title} onClose={onClose}>
      <div className="flex flex-col gap-4 pb-1">
        <p role="status" className="px-1 text-body">{message}</p>
        <Button variant="filled" onClick={onClose}>{t.common.ok}</Button>
      </div>
    </Window>
  );
}
