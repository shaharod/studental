"use client";
/**
 * The page links (tabs) under the greeting. The current page is underlined.
 *
 * Switching tabs slides the page sideways (see TabSlide): to a tab further right, the new page
 * comes in from the right; to a tab further left, from the left. The underline glides along.
 */
import { ViewTransition } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { APP_ROUTES } from "@/lib/app-routes";

const LINKS = [
  { href: APP_ROUTES.home, label: "Home" },
  { href: APP_ROUTES.calendar, label: "Calendar" },
  { href: APP_ROUTES.patients, label: "My Patients" },
  { href: APP_ROUTES.courses, label: "Courses" },
];

/** Names of the two slide directions (also used in globals.css). */
export const TAB_SLIDE = { forward: "tab-forward", back: "tab-back" } as const;

/** Which tab a page belongs to (a page under a link, e.g. one patient, belongs to that link); -1 = none. */
export function tabIndex(path: string): number {
  return LINKS.findIndex((l) => path === l.href || (l.href !== APP_ROUTES.home && path.startsWith(`${l.href}/`)));
}

export function AppNav() {
  const current = tabIndex(usePathname());
  return (
    <nav className="flex justify-between border-b sm:justify-start sm:gap-6 border-zinc-200 dark:border-zinc-800">
      {LINKS.map((l, i) => {
        const active = i === current;
        // The slide direction for this link, from where we are now (none for the current tab).
        const types = current < 0 || active ? undefined : [i > current ? TAB_SLIDE.forward : TAB_SLIDE.back];
        return (
          <Link
            key={l.href}
            href={l.href}
            transitionTypes={types}
            aria-current={active ? "page" : undefined}
            className={`relative pb-2 text-[15px] ${
              active ? "font-medium text-zinc-900 dark:text-zinc-100" : "text-zinc-500 hover:text-zinc-800 dark:text-zinc-400"
            }`}
          >
            {l.label}
            {active && (
              // One underline, moving from the old tab to the new one (the same name on both).
              <ViewTransition name="tab-underline" share="tab-underline" default="none">
                <span aria-hidden className="absolute inset-x-0 -bottom-px h-0.5 bg-zinc-900 dark:bg-zinc-100" />
              </ViewTransition>
            )}
          </Link>
        );
      })}
    </nav>
  );
}
