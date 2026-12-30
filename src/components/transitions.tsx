"use client";
/**
 * Movements between pages (the browser's view transitions, through React's <ViewTransition>).
 * All off under Reduce Motion, and in a browser without them the page simply changes.
 *
 * - <TabPages>: around the pages (all three app layouts). Another tab, the Inbox, Account Settings: the old
 *   page fades into the new one.
 * - <DetailFade id=…>: around the chosen one of a list (a patient, a course, a message, an account screen).
 *   Another one: it fades, also where no card opens it.
 * - "Open": a card grows into the page (or window) it opens, and back:
 *     1. Wrap the card, and the box it becomes, in <OpenCard id="patient-P-7F3K"> (the same id).
 *        An id may be on the screen only ONCE at a time.
 *     2. Open it with <OpenLink href=…> (also for the way back), or router.push(href, OPEN).
 *     3. Not a page but a window on the same page: `const open = useOpenTransition()`, then
 *        open(() => setShown(true)).
 *   Everything else on the page fades. The browser's own Back: React doesn't animate it (its
 *   rule), so what arrives fades in by itself (`sd-arrive`).
 */
import Link from "next/link";
import { usePathname } from "next/navigation";
import { addTransitionType, startTransition, useCallback, useLayoutEffect, useRef, ViewTransition, type ComponentProps, type ReactNode } from "react";

const TYPE = "sd-open";
/** For router.push / router.replace: `router.push(href, OPEN)`. */
export const OPEN = { transitionTypes: [TYPE] };

export function TabPages({ children }: { children: ReactNode }) {
  const tab = usePathname().split("/")[1]; // "", "calendar", "inbox"…
  return (
    // The key changes with the tab: old and new page are a pair with one name, and fade into each other.
    // Inside one tab only an "open" fades; saving, refreshing and the like never do.
    <ViewTransition key={tab} name="sd-page" share="sd-fade" update={{ [TYPE]: "sd-fade", default: "none" }} default="none">
      <Arriving className="flex flex-1 flex-col">{children}</Arriving>
    </ViewTransition>
  );
}

/** The name is the same everywhere: deeper inside a page that changes, React moves only pairs of one name. */
export function DetailFade({ id, className, children }: { id: string; className: string; children: ReactNode }) {
  return (
    <ViewTransition key={id} name="sd-detail" enter="sd-fade" exit="sd-fade" share="sd-fade" default="none">
      <Arriving className={className}>{children}</Arriving>
    </ViewTransition>
  );
}

/** Whether the change now under way is the browser's Back / Forward (without a movement of the browser's own, like a swipe). */
let byHistory = false;
if (typeof window !== "undefined") {
  window.addEventListener("popstate", (e) => (byHistory = !e.hasUAVisualTransition), true);
  // Any tap or key starts something new.
  for (const type of ["pointerdown", "keydown"]) window.addEventListener(type, () => (byHistory = false), true);
}

function Arriving({ className, children }: { className: string; children: ReactNode }) {
  const box = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const el = box.current;
    if (!byHistory || !el || el.getClientRects().length === 0) return; // (a hidden one has nothing to show)
    // Of the parts that arrive together only the outermost fades.
    for (const inner of el.querySelectorAll(".sd-arrive")) inner.classList.remove("sd-arrive");
    el.classList.add("sd-arrive");
    const done = (e: AnimationEvent) => e.target === el && el.classList.remove("sd-arrive");
    el.addEventListener("animationend", done);
    return () => el.removeEventListener("animationend", done);
  }, []);
  return <div ref={box} className={className}>{children}</div>;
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
