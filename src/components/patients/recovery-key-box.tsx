"use client";
/**
 * My recovery key in a grey box, with a copy icon (two squares) on its right.
 * Used when sync is turned on, and on the Account page ("Show my recovery key").
 */
import { useState } from "react";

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
    </div>
  );
}

/** Two overlapping squares: the usual "copy" sign. */
function CopyIcon() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <rect x="9" y="9" width="12" height="12" rx="2" />
      <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" />
    </svg>
  );
}

function CheckIcon() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M20 6 9 17l-5-5" />
    </svg>
  );
}
