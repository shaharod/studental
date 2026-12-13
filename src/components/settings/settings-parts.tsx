/**
 * Building blocks for Account Settings and its own screens (a short list, like a phone's Settings app):
 * the top of each screen ("‹ Back" + title) and a row that opens another screen ("Sync Across My Devices ›").
 */
import Link from "next/link";
import type { ReactNode } from "react";

/** "‹ <back label>" above the screen's title. */
export function SettingsHeader({ backHref, backLabel, title }: { backHref: string; backLabel: string; title: string }) {
  return (
    <div className="flex flex-col gap-2">
      <Link
        href={backHref}
        className="flex items-center gap-1 self-start text-sm text-zinc-600 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100"
      >
        <span aria-hidden className="text-lg leading-none">‹</span> {backLabel}
      </Link>
      <h2 className="text-xl font-semibold">{title}</h2>
    </div>
  );
}

/** The rows of the list, with thin lines between them. */
export function SettingsList({ children }: { children: ReactNode }) {
  return <ul className="divide-y divide-zinc-200 border-y border-zinc-200 dark:divide-zinc-800 dark:border-zinc-800">{children}</ul>;
}

/** A row that opens another screen: the name on the left, a short status (if any) and › on the right. */
export function SettingsRow({ href, label, status }: { href: string; label: string; status?: ReactNode }) {
  return (
    <li>
      <Link href={href} className="flex items-center gap-3 py-3 hover:bg-zinc-50 dark:hover:bg-zinc-900">
        <span className="flex-1 text-sm font-medium">{label}</span>
        {status && <span className="text-sm text-zinc-500 dark:text-zinc-400">{status}</span>}
        <span aria-hidden className="text-lg leading-none text-zinc-400">›</span>
      </Link>
    </li>
  );
}
