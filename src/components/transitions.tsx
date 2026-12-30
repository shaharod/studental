"use client";
/**
 * Movements between pages (the browser's view transitions, through React's <ViewTransition>).
 * All off under Reduce Motion, and in a browser without them the page simply changes.
 *
 * - <TabPages>: around the pages (app layout). Another tab: the old page fades into the new one.
 * - "Open": a card grows into the page (or window) it opens, and back:
 *     1. Wrap the card, and the box it becomes, in <OpenCard id="patient-P-7F3K"> (the same id).
 *        An id may be on the screen only ONCE at a time.
 *     2. Open it with <OpenLink href=…> (also for the way back), or router.push(href, OPEN).
 *     3. Not a page but a window on the same page: `const open = useOpenTransition()`, then
 *        open(() => setShown(true)).
 *   Everything else on the page fades. The browser's own Back does not animate (React's rule).
 */
import Link from "next/link";
import { usePathname } from "next/navigation";
import { addTransitionType, startTransition, useCallback, ViewTransition, type ComponentProps, type ReactNode } from "react";
import { tabIndex } from "@/components/app-nav";

const TYPE = "sd-open";
/** For router.push / router.replace: `router.push(href, OPEN)`. */
export const OPEN = { transitionTypes: [TYPE] };

export function TabPages({ children }: { children: ReactNode }) {
  const tab = tabIndex(usePathname());
  return (
    // The key changes with the tab: old and new page are a pair with one name, and fade into each other.
    // Inside one tab only an "open" fades; saving, refreshing and the like never do.
    <ViewTransition key={tab} name="sd-page" share="sd-fade" update={{ [TYPE]: "sd-fade", default: "none" }} default="none">
      <div className="flex flex-1 flex-col">{children}</div>
    </ViewTransition>
  );
}

export function OpenCard({ id, children }: { id: string; children: ReactNode }) {
  return (
    <ViewTransition name={`sd-open-${id}`} share="sd-open" default="none">
      {children}
    </ViewTransition>
  );
}

export function OpenLink(props: Omit<ComponentProps<typeof Link>, "transitionTypes">) {
  return <Link {...props} {...OPEN} />;
}

export function useOpenTransition(): (change: () => void) => void {
  return useCallback((change) => {
    startTransition(() => {
      addTransitionType(TYPE);
      change();
    });
  }, []);
}
