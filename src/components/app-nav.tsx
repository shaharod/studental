"use client";
/**
 * The page links (tabs) under the greeting. The current page is underlined.
 *
 * Tapping a tab slides the pages (TabSlide): to a tab further right, the new page comes in from
 * the right; further left, from the left. The underline glides to the new tab at the same speed.
 *
 * Offline (O1): a tab opens with a full page load instead, which the service worker answers with
 * the saved copy right away (the app's own page fetch would wait for a server that isn't there).
 */
import { useLayoutEffect, useRef, type MouseEvent } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { APP_ROUTES } from "@/lib/app-routes";
import { prepareTabSlide } from "@/components/tab-slide";
import { useConnection } from "@/components/offline/connection";

const LINKS = [
  { href: APP_ROUTES.home, label: "Home" },
  { href: APP_ROUTES.calendar, label: "Calendar" },
  { href: APP_ROUTES.patients, label: "My Patients" },
  { href: APP_ROUTES.courses, label: "Courses" },
];

/** Which tab a page belongs to (a page under a link, e.g. one patient, belongs to that link); -1 = none. */
export function tabIndex(path: string): number {
  return LINKS.findIndex((l) => path === l.href || (l.href !== APP_ROUTES.home && path.startsWith(`${l.href}/`)));
}

export function AppNav({ slideMs }: { slideMs: number }) {
  const current = tabIndex(usePathname());
  const { online } = useConnection();
  const nav = useRef<HTMLElement>(null);
  const bar = useRef<HTMLSpanElement>(null);

  // Put the underline under the current tab (gliding there once it has been placed the first time),
  // and keep it there when the width changes.
  useLayoutEffect(() => {
    const n = nav.current;
    const b = bar.current;
    if (!n || !b) return;
    const place = () => {
      const tab = n.querySelector<HTMLElement>("[aria-current=page]");
      b.style.opacity = tab ? "1" : "0";
      if (tab) Object.assign(b.style, { left: `${tab.offsetLeft}px`, width: `${tab.offsetWidth}px` });
    };
    place();
    if (!n.dataset.barReady) {
      n.dataset.barReady = "";
      b.getBoundingClientRect(); // the first place counts as the start: no glide from nowhere
    }
    b.style.transition = `left ${slideMs}ms ease-in-out, width ${slideMs}ms ease-in-out`;
    const resized = new ResizeObserver(() => {
      b.style.transition = "none";
      place();
    });
    resized.observe(n);
    return () => resized.disconnect();
  }, [current, slideMs]);

  const tapped = (e: MouseEvent, i: number) => {
    // A new-window click (Cmd/Ctrl/Shift) or the current tab: nothing slides.
    if (current < 0 || i === current || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    if (!online) {
      e.preventDefault();
      window.location.assign(LINKS[i].href);
      return;
    }
    prepareTabSlide(i, i > current ? 1 : -1);
  };

  return (
    <nav ref={nav} className="group relative flex justify-between border-b sm:justify-start sm:gap-6 border-zinc-200 dark:border-zinc-800">
      {LINKS.map((l, i) => {
        const active = i === current;
        return (
          <Link
            key={l.href}
            href={l.href}
            onClick={(e) => tapped(e, i)}
            aria-current={active ? "page" : undefined}
            // Before the moving underline is ready (first load), the tab draws its own.
            className={`-mb-px border-b-2 pb-2 text-[15px] group-data-[bar-ready]:border-transparent ${
              active
                ? "border-zinc-900 font-medium text-zinc-900 dark:border-zinc-100 dark:text-zinc-100"
                : "border-transparent text-zinc-500 hover:text-zinc-800 dark:text-zinc-400"
            }`}
          >
            {l.label}
          </Link>
        );
      })}
      <span ref={bar} aria-hidden className="pointer-events-none absolute -bottom-px left-0 h-0.5 w-0 bg-zinc-900 opacity-0 dark:bg-zinc-100" />
    </nav>
  );
}
