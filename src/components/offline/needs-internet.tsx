"use client";
/**
 * Offline (O1): "Needs internet". While the app is offline, every control that calls the server is
 * turned off (greyed by its own disabled style) and says why in its tooltip and label. Viewing stays on.
 * Owner: offline-screens. Contract: docs/offline-contract.md ("The screens", item 3).
 */
import { useConnection } from "@/components/offline/connection";
import { useT } from "@/lib/i18n/client";

export type GuardProps = { disabled?: boolean; title?: string; "aria-label"?: string };

/**
 * `offline`: the server can't be reached now.
 * `guard(label, disabled)`: props for a button that calls the server; spread them AFTER the
 * button's own aria-label / title. Online: just `disabled` (the button's own label stays).
 * Offline: disabled, with "<label> (Needs internet)" as tooltip and label.
 */
export function useNeedsInternet() {
  const { online } = useConnection();
  const t = useT();
  const guard = (label?: string, disabled?: boolean): GuardProps => {
    if (online) return { disabled };
    const text = label ? t.offline.needsInternetFor(label) : t.offline.needsInternet;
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
  const t = useT();
  if (online) return null;
  return <p className={`text-footnote text-ink-2 ${className}`}>{t.offline.needsInternet}</p>;
}
