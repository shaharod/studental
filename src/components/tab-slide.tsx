"use client";
/**
 * The page under the tabs. Tapping a tab slides the pages like a carousel: the old page moves out
 * one screen width to the side while the new one comes in from the other side, right next to it.
 *
 * How: when a tab is tapped, AppNav calls `prepareTabSlide`, which keeps a copy of the page on
 * screen. When the new page has arrived (the server can take a moment), the copy is put where the
 * page was and both move together; then the copy is removed. Plain animations, so it looks the same
 * in every browser (the browser's own page-transition feature misbehaved on iPhone).
 *
 * Anything else (a page under the same tab, a refresh after saving, other links) changes the page
 * without moving it.
 */
import { useLayoutEffect, useRef, type ReactNode } from "react";
import { usePathname } from "next/navigation";
import { tabIndex } from "@/components/app-nav";

/** A slide waiting for the new page: to which tab, which way (1 = a later tab: from the right, or from the left in Hebrew), and the old page's copy. */
let pending: { tab: number; dir: 1 | -1; copy: HTMLElement } | null = null;
/** The page element on screen now (there is only one TabSlide). */
let current: HTMLElement | null = null;

const EASE = "cubic-bezier(0.4, 0, 0.2, 1)";

/** Called when a tab is tapped: remember the page as it looks now, to slide it out. */
export function prepareTabSlide(tab: number, dir: 1 | -1): void {
  pending = null;
  if (!current || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const copy = current.cloneNode(true) as HTMLElement;
  copy.setAttribute("aria-hidden", "true");
  copy.inert = true;
  copy.style.cssText = "position:absolute;pointer-events:none";
  // Floating buttons (e.g. the calendar's +) would jump while moving: leave them out of the copy.
  copy.querySelectorAll(".fixed").forEach((el) => el.remove());
  pending = { tab, dir, copy };
}

export function TabSlide({ children, slideMs }: { children: ReactNode; slideMs: number }) {
  const tab = tabIndex(usePathname());
  const ref = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    const page = ref.current;
    current = page;
    return () => {
      if (current === page) current = null;
    };
  });

  // The new tab's page is on screen (before it is painted): start the slide.
  useLayoutEffect(() => {
    const page = ref.current;
    const slide = pending;
    pending = null;
    if (!page || !slide || slide.tab !== tab) return;
    // The copy goes exactly where the old page was (the new page's place).
    Object.assign(slide.copy.style, { left: `${page.offsetLeft}px`, width: `${page.offsetWidth}px`, top: `${page.offsetTop}px` });
    page.parentElement!.append(slide.copy);
    page.dataset.tabSliding = "";
    // Right-to-left (Hebrew): the tabs run the other way, so a later tab comes in from the left.
    const side = slide.dir * (getComputedStyle(page).direction === "rtl" ? -1 : 1);
    const width = innerWidth;
    const timing = { duration: slideMs, easing: EASE };
    const out = slide.copy.animate([{ transform: "translateX(0)" }, { transform: `translateX(${-side * width}px)` }], { ...timing, fill: "forwards" });
    const into = page.animate([{ transform: `translateX(${side * width}px)` }, { transform: "translateX(0)" }], timing);
    const done = () => {
      slide.copy.remove();
      delete page.dataset.tabSliding;
    };
    into.finished.then(done, done);
    return () => {
      out.cancel();
      into.cancel();
      done();
    };
  }, [tab, slideMs]);

  return (
    // The frame reaches the screen edges (over the page margins) and hides whatever is outside it
    // sideways, so the pages move edge to edge and nothing scrolls while they do.
    <div className="relative mx-[calc(var(--sd-page-x)*-1)] flex flex-1 flex-col px-page [overflow-x:clip]">
      <div ref={ref} className="flex flex-1 flex-col">
        {children}
      </div>
    </div>
  );
}
