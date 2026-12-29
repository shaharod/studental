"use client";
/**
 * A title on ONE line where it can be (user, 2026-12-29): when it is wider than its box, its letters get
 * a little smaller (down to `minScale` of the normal size). If even that is too wide, it goes on two
 * balanced lines at that size instead (never cut with "…", words never changed).
 * Measured again whenever the box changes size (phone turned, window resized).
 *
 * Use it in place of the heading's own tag: `<FitLine as="h1" className="text-large-title">…</FitLine>`.
 */
import { useLayoutEffect, useRef, type ElementType, type ReactNode } from "react";

/** The smallest a title may shrink to, as a share of its normal size; below that it wraps instead
 *  (also used by the guide's titles, app/(settings)/guide/fit-titles.tsx). */
export const TITLE_MIN_SCALE = 0.8;

export function FitLine({
  as: Tag = "h1",
  className = "",
  minScale = TITLE_MIN_SCALE,
  children,
  ...rest
}: {
  as?: ElementType;
  className?: string;
  /** The smallest size, as a share of the normal one (0.8 = 80%). */
  minScale?: number;
  children: ReactNode;
  id?: string;
}) {
  const ref = useRef<HTMLElement>(null);

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    // Exact widths (fractions of a pixel): scrollWidth rounds, so a title less than a pixel too wide
    // looked as if it fit and was cut with "…" (at its start in Hebrew, at its end in English).
    const range = document.createRange();
    const textWidth = () => {
      range.selectNodeContents(el);
      return range.getBoundingClientRect().width;
    };
    const boxWidth = () => {
      const cs = getComputedStyle(el);
      return el.getBoundingClientRect().width - parseFloat(cs.paddingInlineStart) - parseFloat(cs.paddingInlineEnd);
    };
    const tooWide = () => textWidth() > boxWidth();
    const fit = () => {
      // Back to the normal size and one line (from the classes), then shrink if needed.
      el.style.fontSize = "";
      el.style.whiteSpace = "";
      el.style.textWrap = "";
      const normal = parseFloat(getComputedStyle(el).fontSize);
      if (!tooWide() || !normal) return;
      // Small letters are a little wider for their size (Apple's font), so measure again after each shrink.
      let size = normal;
      for (let pass = 0; pass < 5 && tooWide() && size > normal * minScale; pass++) {
        size = Math.max(normal * minScale, size * (boxWidth() / textWidth()));
        el.style.fontSize = `${size}px`;
      }
      if (tooWide()) {
        // Too long even at the smallest size: stays at that size, on two (balanced) lines.
        el.style.fontSize = `${normal * minScale}px`;
        el.style.whiteSpace = "normal";
        el.style.textWrap = "balance";
        return;
      }
      // The browser measures in whole pixels: a hair smaller, so a hidden half pixel doesn't cut the end.
      el.style.fontSize = `${Math.max(normal * minScale, size * 0.99)}px`;
    };
    fit();
    const watch = new ResizeObserver(fit);
    watch.observe(el.parentElement ?? el);
    return () => watch.disconnect();
  }, [children, minScale]);

  return (
    <Tag ref={ref} {...rest} className={`min-w-0 overflow-hidden text-ellipsis whitespace-nowrap ${className}`}>
      {children}
    </Tag>
  );
}
