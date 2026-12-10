"use client";
/** Shown when booking isn't possible because I have no free time: close, or go set free time. */
import { Button, Dialog } from "@/components/ui/dialog";

export function NeedFreeTimeDialog({
  message,
  onClose,
  onSetFreeTime,
}: {
  message: string;
  onClose: () => void;
  onSetFreeTime: () => void;
}) {
  return (
    <Dialog title="Can't book yet" onClose={onClose}>
      <div className="flex flex-col gap-4">
        <p role="alert" className="text-sm">{message}</p>
        <div className="flex flex-col gap-2">
          <Button variant="primary" onClick={onSetFreeTime}>Set free time</Button>
          <Button onClick={onClose}>Close window</Button>
        </div>
      </div>
    </Dialog>
  );
}
