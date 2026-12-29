"use client";
/**
 * Keeps every title inside the guide on one line. The guide's text is ready-made HTML, so its headings
 * can't use <FitLine> (components/ui/fit-line.tsx); this does the same to them: a title wider than its
 * line gets smaller letters, down to TITLE_MIN_SCALE; past that it goes on two balanced lines at that
 * size (never "…", words never changed).
 * Measured again when the page changes width.
 */
import { useLayoutEffect, useRef, type ReactNode } from "react";
import { TITLE_MIN_SCALE } from "@/components/ui/fit-line";
/** Small letters are a little wider for their size (Apple's font), so one shrink isn't enough: measure again. */
const MAX_PASSES = 5;
const SPARE = 0.99;

export function FitTitles({ children }: { children: ReactNode }) {
  const box = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    const titles = [...el.querySelectorAll<HTMLElement>("h1, h2, h3")];
    let width = 0;
    const fit = () => {
      if (el.clientWidth === width) return; // only the height changed (a picture loaded)
      width = el.clientWidth;
      for (const t of titles) Object.assign(t.style, { fontSize: "", whiteSpace: "", textWrap: "" });
      const smallest = titles.map((t) => parseFloat(getComputedStyle(t).fontSize) * TITLE_MIN_SCALE);
      const shrunk = new Map<number, number>(); // title number → its new size
      const apply = () => shrunk.forEach((size, i) => (titles[i].style.fontSize = `${size}px`));
      for (let pass = 0; pass < MAX_PASSES; pass++) {
        // Measure all first, then change: the browser lays the long page out once per pass, not once per title.
        const wide = titles.flatMap((t, i) => (t.scrollWidth > t.clientWidth ? [i] : []));
        const next = wide.map((i) => parseFloat(getComputedStyle(titles[i]).fontSize) * (titles[i].clientWidth / titles[i].scrollWidth));
        if (wide.length === 0) break;
        wide.forEach((i, n) => shrunk.set(i, Math.max(smallest[i], next[n])));
        apply();
      }
      // The browser measures in whole pixels: a hair smaller, so a hidden half pixel doesn't bring the "…".
      shrunk.forEach((size, i) => shrunk.set(i, Math.max(smallest[i], size * SPARE)));
      apply();
      // Still too wide at the smallest size: that size, on two balanced lines.
      titles.forEach((t, i) => {
        if (t.scrollWidth > t.clientWidth) Object.assign(t.style, { fontSize: `${smallest[i]}px`, whiteSpace: "normal", textWrap: "balance" });
      });
    };
    fit();
    const watch = new ResizeObserver(fit);
    watch.observe(el);
    return () => watch.disconnect();
  }, []);
  return <div ref={box}>{children}</div>;
}
