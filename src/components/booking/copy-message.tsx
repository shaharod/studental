"use client";
/**
 * Copy Message: the text for the patient goes to the clipboard, to paste in the chat the student already has
 * with them. `main` = the one filled button (while names are off there is no WhatsApp button next to it).
 */
import { useState } from "react";
import { bigButtonClass } from "@/components/ui/button";
import { FormError } from "@/components/ui/form";
import { CheckIcon, CopyIcon } from "@/components/ui/icons";
import { useT } from "@/lib/i18n/client";

export function CopyMessage({ message, main = false }: { message: string; main?: boolean }) {
  const T = useT().booking;
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState<string>();

  async function copy() {
    try {
      await navigator.clipboard.writeText(message);
      setCopied(true);
      setError(undefined);
    } catch {
      setError(T.copyFailed);
    }
  }

  return (
    <>
      <button type="button" onClick={copy} className={bigButtonClass(main ? "filled" : "grey")}>
        {copied ? <CheckIcon /> : <CopyIcon />}
        <span className="sd-press-text">{copied ? T.copied : T.copyMessage}</span>
      </button>
      <FormError message={error} />
    </>
  );
}
