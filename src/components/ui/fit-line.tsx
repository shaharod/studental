"use client";
/**
 * A title that always stays on ONE line (user, 2026-12-29): when it is wider than its box, its
 * letters get smaller (down to `minScale` of the normal size); only past that is the end cut
 * with "…". Measured again whenever the box changes size (phone turned, window resized).
 *
 * Use it in place of the heading's own tag: `<FitLine as="h1" className="text-large-title">…</FitLine>`.
 */
import { useLayoutEffect, useRef, type ElementType, type ReactNode } from "react";

export function FitLine({
  as: Tag = "h1",
  className = "",
  minScale = 0.6,
  children,
  ...rest
}: {
  as?: ElementType;
  className?: string;
  /** The smallest size, as a share of the normal one (0.6 = 60%). */
  minScale?: number;
  children: ReactNode;
  id?: string;
}) {
  const ref = useRef<HTMLElement>(null);

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const fit = () => {
      el.style.fontSize = ""; // back to the normal size (from the class), then shrink if needed
      const normal = parseFloat(getComputedStyle(el).fontSize);
      if (el.scrollWidth <= el.clientWidth || !normal) return;
      // Small letters are a little wider for their size (Apple's font), so measure again after each shrink.
      let size = normal;
      for (let pass = 0; pass < 5 && el.scrollWidth > el.clientWidth && size > normal * minScale; pass++) {
        size = Math.max(normal * minScale, size * (el.clientWidth / el.scrollWidth));
        el.style.fontSize = `${size}px`;
      }
      // The browser measures in whole pixels: a hair smaller, so a hidden half pixel doesn't bring the "…".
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
