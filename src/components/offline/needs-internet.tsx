"use client";
/**
 * Offline (O1): "Needs internet". While the app is offline, every control that calls the server is
 * turned off (greyed by its own disabled style) and says why in its tooltip and label. Viewing stays on.
 * Owner: offline-screens. Contract: docs/offline-contract.md ("The screens", item 3).
 */
import { useConnection } from "@/components/offline/connection";
import { NEEDS_INTERNET } from "@/lib/form-messages";

export type GuardProps = { disabled?: boolean; title?: string; "aria-label"?: string };

/**
 * `offline`: the server can't be reached now.
 * `guard(label, disabled)`: props for a button that calls the server; spread them AFTER the
 * button's own aria-label / title. Online: just `disabled` (the button's own label stays).
 * Offline: disabled, with "<label> (Needs internet)" as tooltip and label.
 */
export function useNeedsInternet() {
  const { online } = useConnection();
  const guard = (label?: string, disabled?: boolean): GuardProps => {
    if (online) return { disabled };
    const text = label ? `${label} (${NEEDS_INTERNET})` : NEEDS_INTERNET;
    return { disabled: true, title: text, "aria-label": text };
  };
  return { offline: !online, guard };
}

/**
 * A small grey "Needs internet" line, shown only while offline: under a dialog's buttons, where a
 * disabled button alone wouldn't say why.
 */
export function NeedsInternetNote({ className = "" }: { className?: string }) {
  const { online } = useConnection();
  if (online) return null;
  return <p className={`text-xs text-zinc-500 dark:text-zinc-400 ${className}`}>{NEEDS_INTERNET}</p>;
}
