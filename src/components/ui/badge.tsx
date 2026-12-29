/**
 * Badge: the red count on the Inbox and tab icons (nothing shown at 0; "<max>+" above max).
 * Pill: a small grey or blue label next to a name ("This Device").
 */
import type { ReactNode } from "react";

/** max: above it the badge says "<max>+" (config nav.requestBadgeMax for the Inbox). */
export function Badge({ count, label, max = 99 }: { count: number; label?: string; max?: number }) {
  if (count <= 0) return null;
  return (
    <span
      aria-label={label}
      className="inline-flex h-[1.125rem] min-w-[1.125rem] items-center justify-center rounded-full bg-badge px-1 text-badge font-semibold text-white tabular-nums"
    >
      {count > max ? `${max}+` : count}
    </span>
  );
}

export function Pill({ children, tone = "grey" }: { children: ReactNode; tone?: "grey" | "blue" }) {
  return (
    <span
      className={`inline-flex items-center rounded-full px-2 py-0.5 text-caption font-medium ${
        tone === "blue" ? "bg-accent-tint text-accent" : "bg-surface-2 text-ink-2"
      }`}
    >
      {children}
    </span>
  );
}
