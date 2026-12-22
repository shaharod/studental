"use client";
/**
 * My recovery key in a grey box, with a copy icon (two squares) on its right.
 * Used when sync is turned on, and on the Account page ("Show my recovery key").
 */
import { useState } from "react";
import { CheckIcon, CopyIcon } from "@/components/ui/icons";
import { NeverAskNote } from "@/components/security/never-ask-note";

export function RecoveryKeyBox({ recoveryKey }: { recoveryKey: string }) {
  const [copied, setCopied] = useState(false);
  const [failed, setFailed] = useState(false);

  async function copy() {
    try {
      await navigator.clipboard.writeText(recoveryKey);
      setFailed(false);
      setCopied(true);
    } catch {
      setFailed(true);
    }
  }

  return (
    <div className="flex flex-col gap-1">
      <div className="flex items-center gap-2 rounded-lg bg-zinc-100 p-3 dark:bg-zinc-800" dir="ltr">
        <p
          aria-label="Your recovery key"
          className="flex-1 text-center font-mono text-lg font-semibold tracking-wide break-all select-all"
        >
          {recoveryKey}
        </p>
        <button
          type="button"
          onClick={copy}
          aria-label={copied ? "Copied" : "Copy key"}
          title={copied ? "Copied" : "Copy key"}
          className="shrink-0 rounded-md p-2 text-zinc-700 hover:bg-zinc-200 dark:text-zinc-200 dark:hover:bg-zinc-700"
        >
          {copied ? <CheckIcon /> : <CopyIcon />}
        </button>
      </div>
      {copied && <p role="status" className="text-right text-xs text-zinc-600 dark:text-zinc-400">Copied</p>}
      {failed && (
        <p role="alert" className="text-sm text-red-700 dark:text-red-300">
          Couldn&apos;t copy here. Select the key and copy it by hand.
        </p>
      )}
      <NeverAskNote />
    </div>
  );
}
