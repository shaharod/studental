"use client";
/**
 * Stage E1: the welcome message, shown on Home once right after each login (not every time the app opens,
 * so it gets read). It reminds the user that the app holds sensitive information.
 *
 * OK (or closing the window) removes "?welcome=1" from the address, so a refresh doesn't show it again.
 */
import { useState } from "react";
import { Button, Dialog } from "@/components/ui/dialog";
import { ROUTES } from "@/lib/auth/routes";

export function WelcomeDialog() {
  const [open, setOpen] = useState(true);
  if (!open) return null;

  function close() {
    setOpen(false);
    window.history.replaceState(null, "", ROUTES.home);
  }

  return (
    <Dialog title="Welcome!" onClose={close}>
      <div className="flex flex-col gap-4">
        <p className="text-sm">This app holds sensitive information (patient names and procedures).</p>
        <Button variant="primary" onClick={close}>OK</Button>
      </div>
    </Dialog>
  );
}
